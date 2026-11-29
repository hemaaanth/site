import { createClient } from '@sanity/client'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createHmac, scrypt, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import { promisify } from 'node:util'

import { isPhotoSlug, maxGalleryPhotos, photoAssetPattern, photoIdPattern, photoKeyPattern, photoTeaserPattern } from './photo-format.mjs'
import { createPhotoStorage } from './photo-storage.mjs'

type StoredPhoto = {
  _key: string
  asset: string
  width: number
  height: number
  widths: number[]
  teaser?: string
  alt?: string
}

type Gallery = {
  _id: string
  _rev: string
  access: 'public' | 'locked'
  title: string
  photos?: StoredPhoto[]
}

export type GalleryTile = {
  tileKey: string
  ratio: number
  teaser?: string
}

export type GalleryPhoto = GalleryTile & {
  fileKey: string
  alt: string
  width: number
  height: number
  widths: number[]
}

const sessionSeconds = 4 * 60 * 60
const attemptWindowSeconds = 10 * 60
const attemptLimit = 5
const hashPassword = promisify(scrypt)
const passwordDigestPattern = /^[a-f0-9]{32}\.[a-f0-9]{64}$/
const signaturePattern = /^[A-Za-z0-9_-]{43}$/

function config() {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID
  const token = process.env.PHOTOS_SANITY_READ_TOKEN
  const secret = process.env.PHOTOS_SESSION_SECRET
  const storage = createPhotoStorage()
  let passwords: Record<string, string>
  let origin: URL
  try {
    origin = new URL(process.env.PHOTOS_ORIGIN ?? '')
    passwords = JSON.parse(process.env.PHOTOS_PASSWORD_HASHES ?? '{}')
  } catch {
    return null
  }
  if (!projectId || !token || !secret || !signaturePattern.test(secret) || !storage ||
      origin.protocol !== 'https:' || origin.href !== `${origin.origin}/` ||
      !passwords || Array.isArray(passwords) || typeof passwords !== 'object') return null

  return {
    origin: origin.origin,
    passwords,
    secret,
    storage,
    client: createClient({
      projectId,
      dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || 'production',
      apiVersion: '2024-01-01',
      token,
      useCdn: false,
      perspective: 'published',
    }),
  }
}

function sign(secret: string, ...parts: (string | number)[]) {
  return createHmac('sha256', Buffer.from(secret, 'base64url'))
    .update(JSON.stringify(parts)).digest('base64url')
}

function equal(left: string, right: string) {
  return left.length === right.length && timingSafeEqual(Buffer.from(left), Buffer.from(right))
}

function cookieName(slug: string) {
  return `__Host-photo-${slug}`
}

function sessionSignature(secret: string, gallery: Gallery, slug: string, digest: string, expiry: number) {
  return sign(secret, 'session', gallery._id, gallery._rev, slug, digest, expiry)
}

function nowSeconds() {
  return Math.floor(Date.now() / 1000)
}

export function setPhotoHeaders(response: ServerResponse) {
  response.setHeader('Cache-Control', 'private, no-store, max-age=0, must-revalidate')
  response.setHeader('CDN-Cache-Control', 'no-store')
  response.setHeader('Vercel-CDN-Cache-Control', 'no-store')
  response.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive')
  response.setHeader('Referrer-Policy', 'no-referrer')
}

export async function photoAccess(
  slug: unknown,
  cookies: Partial<Record<string, string>>,
  mode: 'page' | 'asset' | 'unlock',
  key = '',
) {
  if (typeof slug !== 'string' || !isPhotoSlug(slug)) return { state: 'missing' } as const
  const settings = config()
  if (!settings) return { state: 'unavailable' } as const

  try {
    const galleries = await settings.client.fetch<Gallery[]>(`*[_type == "photoGallery" &&
      _id in path("gallery.*") && slug.current == $slug][0...2]{
        _id, _rev, access, title,
        "photos": select($mode == "page" => photos[]{_key, width, height, widths, teaser, alt},
          $mode == "asset" => photos[_key == $key]{_key, asset, widths})
      }`, { slug, key, mode }, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
    if (galleries.length !== 1) return { state: 'missing' } as const
    const gallery = galleries[0]
    if (!photoIdPattern.test(gallery._id) || !gallery._rev) return { state: 'missing' } as const
    if (gallery.access === 'public') return { state: 'allowed', gallery, settings } as const
    if (gallery.access !== 'locked') return { state: 'missing' } as const

    const digest = Object.hasOwn(settings.passwords, slug) ? settings.passwords[slug] : ''
    if (typeof digest !== 'string' || !passwordDigestPattern.test(digest)) {
      return { state: 'unavailable' } as const
    }
    const [expires, signature, extra] = (cookies[cookieName(slug)] ?? '').split('.')
    const expiry = Number(expires)
    if (!extra && Number.isSafeInteger(expiry) && expiry > nowSeconds() &&
        signaturePattern.test(signature ?? '') &&
        equal(signature, sessionSignature(settings.secret, gallery, slug, digest, expiry))) {
      return { state: 'allowed', gallery, settings } as const
    }
    return { state: 'locked', gallery, settings, digest } as const
  } catch {
    return { state: 'unavailable' } as const
  }
}

export function galleryTiles(gallery: Gallery, secret: string): GalleryTile[] | null {
  const stored = gallery.photos ?? []
  if (!Array.isArray(stored) || stored.length > maxGalleryPhotos) return null
  const keys = new Set<string>()
  const tiles: GalleryTile[] = []
  for (const photo of stored) {
    if (!photo) return null
    const { _key, width, height, teaser } = photo
    if (typeof _key !== 'string' || !photoKeyPattern.test(_key) || keys.has(_key) ||
        !Number.isInteger(width) || width < 1 || width > 4096 ||
        !Number.isInteger(height) || height < 1 || height > 4096) return null
    keys.add(_key)
    tiles.push({
      tileKey: sign(secret, 'tile', gallery._id, _key).slice(0, 22),
      ratio: width / height,
      ...(typeof teaser === 'string' && photoTeaserPattern.test(teaser) ? { teaser } : {}),
    })
  }
  return tiles
}

export function galleryPhotos(gallery: Gallery, tiles: GalleryTile[]): GalleryPhoto[] | null {
  if (typeof gallery.title !== 'string' || !gallery.title.trim() || gallery.title.length > 160) return null
  const photos: GalleryPhoto[] = []
  for (const [index, { _key, width, height, widths, alt }] of (gallery.photos ?? []).entries()) {
    if (!Array.isArray(widths) || !widths.length || widths.length > 5 ||
        !widths.every((size, index) => Number.isInteger(size) && size > (widths[index - 1] ?? 0) &&
          size <= Math.min(width, 1920)) ||
        typeof alt !== 'string' || !alt.trim() || alt.length > 300) return null
    photos.push({ ...tiles[index], fileKey: _key, width, height, widths, alt })
  }
  return photos
}

export function storedPhoto(gallery: Gallery, key: string, variant: string) {
  const photo = gallery.photos?.length === 1 && gallery.photos[0]
  if (!photo || photo._key !== key || !photoAssetPattern.test(photo.asset)) return null
  return variant === 'detail' || (Array.isArray(photo.widths) && photo.widths.includes(Number(variant))) ? photo : null
}

export async function unlockGallery(
  access: Extract<Awaited<ReturnType<typeof photoAccess>>, { state: 'locked' }>,
  slug: string,
  password: string,
  request: IncomingMessage,
) {
  const { settings, gallery, digest } = access
  const forwarded = process.env.VERCEL === '1' ? request.headers['x-vercel-forwarded-for'] : undefined
  const address = typeof forwarded === 'string' ? forwarded : request.socket.remoteAddress
  if (!address || !isIP(address)) return { status: 503 } as const

  const now = nowSeconds()
  const window = Math.floor(now / attemptWindowSeconds)
  const attemptKey = sign(settings.secret, 'attempt', gallery._id, address, window)
  for (let slot = 0; slot < attemptLimit; slot++) {
    const reservation = await settings.storage(`photo-attempts/${attemptKey}/${slot}`, {
      method: 'PUT',
      headers: { 'If-None-Match': '*' },
      body: '',
    })
    await reservation.body?.cancel()
    if (reservation.status === 412) continue
    if (!reservation.ok) return { status: 503 } as const

    const [saltHex, expected] = digest.split('.')
    const salt = Buffer.from(saltHex, 'hex')
    const matches = async (value: string) => equal((await hashPassword(value, salt, 32) as Buffer).toString('hex'), expected)
    const pasted = password.trim()
    if (!await matches(password) && !(pasted && pasted !== password && await matches(pasted))) {
      return { status: 401 } as const
    }

    const expiry = nowSeconds() + sessionSeconds
    const signature = sessionSignature(settings.secret, gallery, slug, digest, expiry)
    return {
      status: 204,
      cookie: `${cookieName(slug)}=${expiry}.${signature}; Path=/; Max-Age=${sessionSeconds}; Secure; HttpOnly; SameSite=Lax`,
    } as const
  }
  return { status: 429, retryAfter: attemptWindowSeconds - now % attemptWindowSeconds } as const
}
