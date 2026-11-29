import { createClient } from '@sanity/client'
import { createHash } from 'node:crypto'
import { readFile, realpath, stat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import sharp from 'sharp'

import { isPhotoSlug, maxGalleryPhotos, maxPhotoBytes, photoObjectKey, photoWidths } from '../lib/photo-format.mjs'
import { createPhotoStorage } from '../lib/photo-storage.mjs'

class ImportError extends Error {}

const digest = value => createHash('sha256').update(value).digest('hex')
const hasText = (value, length) => typeof value === 'string' && value.trim() && value.length <= length

async function encode(image, highestQuality) {
  for (const quality of [highestQuality, 82, 74, 66].filter((value, index) => index === 0 || value < highestQuality)) {
    const output = await image.clone().webp({ quality }).toBuffer({ resolveWithObject: true })
    if (output.data.length <= maxPhotoBytes) return output
  }
  throw new ImportError('An image exceeds the delivery limit after compression. Resize it and retry.')
}

async function upload(storage, id, asset, variant, data) {
  const response = await storage(photoObjectKey(id, asset, variant), {
    method: 'PUT', body: data,
    headers: { 'Content-Type': 'image/webp', 'If-None-Match': '*' },
  })
  await response.body?.cancel()
  if (!response.ok && response.status !== 412) throw new ImportError('R2 could not save an image variant.')
}

async function preparePhoto(folder, entry, id, storage) {
  const path = await realpath(join(folder, entry.file))
  const info = await stat(path)
  if (dirname(path) !== folder || !info.isFile() || info.size > 100_000_000) {
    throw new ImportError('Use regular image files under 100 MB directly inside the gallery folder.')
  }

  const input = await readFile(path)
  const asset = createHash('sha256').update('photo-webp-v1\0').update(input).digest('hex')
  const original = sharp(input, { limitInputPixels: 120_000_000 }).autoOrient()
  const detail = await encode(original.clone().resize({ width: 4096, height: 4096, fit: 'inside', withoutEnlargement: true }), 90)
  const { width, height } = detail.info
  const widths = [...new Set(photoWidths.map(candidate => Math.min(candidate, width)))]
  const blur = await original.clone().resize({ width: 24, height: 24, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 40 }).toBuffer()
  await upload(storage, id, asset, 'detail', detail.data)
  for (const size of widths) {
    const variant = await encode(original.clone().resize({ width: size, withoutEnlargement: true }), 84)
    await upload(storage, id, asset, size, variant.data)
  }
  return {
    _type: 'galleryPhoto', _key: digest(entry.file).slice(0, 32), asset, width, height, widths,
    alt: entry.alt, blur: `data:image/webp;base64,${blur.toString('base64')}`,
  }
}

async function main() {
  const [command, ...extra] = process.argv.slice(2)
  if (!command || extra.length) throw new ImportError('Usage: npm run photos:import -- /path/to/gallery-folder')
  const folder = await realpath(command)
  const manifest = JSON.parse(await readFile(join(folder, 'gallery.json'), 'utf8'))
  const { id, title, slug, access, photos } = manifest
  if (!isPhotoSlug(id) || !isPhotoSlug(slug) || !hasText(title, 160) || !['public', 'locked'].includes(access) ||
      !Array.isArray(photos) || !photos.length || photos.length > maxGalleryPhotos ||
      photos.some(photo => !photo || !hasText(photo.file, 240) || !hasText(photo.alt, 300) ||
        photo.file !== basename(photo.file) || !/\.(?:jpe?g|png|webp|tiff?|avif)$/i.test(photo.file)) ||
      new Set(photos.map(photo => photo.file)).size !== photos.length) {
    throw new ImportError('Check gallery.json: use unique local filenames, valid id and slug, title, access, and alt text.')
  }

  const storage = createPhotoStorage()
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID
  const token = process.env.PHOTOS_SANITY_WRITE_TOKEN
  if (!storage || !projectId || !token) throw new ImportError('Photo importer environment is incomplete.')
  const client = createClient({ projectId, dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || 'production',
    token, apiVersion: '2024-01-01', perspective: 'raw', useCdn: false })
  const publishedId = `gallery.${id}`
  const draftId = `drafts.${publishedId}`
  const [draft, published] = await client.getDocuments([draftId, publishedId])
  const existing = draft ?? published
  if ([draft, published].some(doc => doc && doc._type !== 'photoGallery')) {
    throw new ImportError('This gallery ID is already in use.')
  }
  const currentSlug = existing?.slug?.current ?? slug
  const duplicates = await client.fetch(`count(*[_type == "photoGallery" && slug.current == $slug &&
    !(_id in $ownIds)])`, { slug: currentSlug, ownIds: [publishedId, draftId] })
  if (duplicates) throw new ImportError('This gallery slug is already in use.')

  const imported = new Map()
  for (const entry of photos) {
    const photo = await preparePhoto(folder, entry, publishedId, storage)
    imported.set(photo._key, photo)
  }
  const nextPhotos = (existing?.photos ?? []).map(photo => {
    const update = imported.get(photo._key)
    imported.delete(photo._key)
    return update ? { ...update, alt: photo.alt } : photo
  }).concat([...imported.values()])
  if (nextPhotos.length > maxGalleryPhotos) throw new ImportError('This gallery has too many photos.')

  const unchanged = existing && nextPhotos.length === existing.photos?.length &&
    nextPhotos.every((photo, index) => photo._key === existing.photos[index]._key && photo.asset === existing.photos[index].asset)
  if (unchanged) {
    console.log('No new or changed photos. Studio edits were kept.')
    return
  }

  if (draft) {
    await client.patch(draftId).ifRevisionId(draft._rev).set({ photos: nextPhotos }).commit()
  } else {
    await client.create({
      _id: draftId, _type: 'photoGallery', title: existing?.title ?? title,
      slug: { _type: 'slug', current: currentSlug }, access: existing?.access ?? access, photos: nextPhotos,
    })
  }
  console.log(`Draft saved with ${nextPhotos.length} photos. Review and publish it in Studio.`)
}

try {
  await main()
} catch (error) {
  console.error(error instanceof ImportError ? error.message : 'Import failed. Check the manifest, image files, service access, and concurrent Studio edits.')
  process.exitCode = 1
}
