export const photoSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const photoKeyPattern = /^[a-f0-9]{32}$/
export const photoAssetPattern = /^[a-f0-9]{64}$/
export const photoIdPattern = /^gallery\.[a-z0-9]+(?:-[a-z0-9]+)*$/
export const photoTeaserPattern = /^[0-9a-f]{48}$/
export const photoWidths = [320, 640, 960, 1280, 1920]
export const maxPhotoBytes = 4_000_000
export const maxGalleryPhotos = 100

export function isPhotoSlug(value) {
  return typeof value === 'string' && value.length <= 64 && photoSlugPattern.test(value)
}

export function photoObjectKey(documentId, asset, variant) {
  return `photos/${documentId}/${asset}/${variant}.webp`
}
