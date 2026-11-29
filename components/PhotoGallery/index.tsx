import Image from 'next/image'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import type { GalleryPhoto } from '../../lib/photos'

const aspect = ({ width, height }: GalleryPhoto) => width / height

function columns(photos: GalleryPhoto[]) {
  return photos.map(photo => `minmax(0, ${aspect(photo)}fr)`).join(' ')
}

function sizesFor(wide = 1, narrow = wide, portrait = 0) {
  const size = (share: number) => `calc(${(share * 100).toFixed(3)}vw - ${(share * 48).toFixed(3)}px)`
  const limit = (value: string, share: number) => portrait && share === 1 ? `min(${value}, ${28 * portrait}rem)` : value
  return `(max-width: 599px) ${limit(size(narrow), narrow)}, (min-width: 896px) ${limit(`${Math.ceil(848 * wide)}px`, wide)}, ${limit(size(wide), wide)}`
}

function fileUrl(slug: string, photo: GalleryPhoto, variant: number | 'detail') {
  return `/api/photos/${slug}/${photo.key}/${variant}`
}

export default function PhotoGallery({ slug, photos }: { slug: string; photos: GalleryPhoto[] }) {
  const [active, setActive] = useState<GalleryPhoto | null>(null)
  const [failed, setFailed] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  function tile(photo: GalleryPhoto, sizes: string, eager = false) {
    const source = fileUrl(slug, photo, photo.widths[Math.min(1, photo.widths.length - 1)])
    return (
      <button
        key={photo.key}
        type="button"
        className="photo-tile"
        data-portrait={aspect(photo) < 1 || undefined}
        aria-label={`Open photo: ${photo.alt}`}
        aria-haspopup="dialog"
        onClick={event => {
          opener.current = event.currentTarget
          setFailed(false)
          setActive(photo)
          dialog.current?.showModal()
        }}
        style={{ '--photo-ratio': aspect(photo), backgroundImage: `url(${photo.blur})` } as CSSProperties}
      >
        <picture>
          <source srcSet={photo.widths.map(width => `${fileUrl(slug, photo, width)} ${width}w`).join(', ')} sizes={eager ? sizes : `auto, ${sizes}`} />
          <Image unoptimized src={source} alt={photo.alt} width={photo.width} height={photo.height}
            loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} />
        </picture>
      </button>
    )
  }

  function single(photo: GalleryPhoto, eager = false, lead = false) {
    return (
      <div className={lead ? 'photo-lead' : 'photo-single'}>
        {tile(photo, sizesFor(1, 1, aspect(photo) < 1 ? aspect(photo) : 0), eager)}
      </div>
    )
  }

  function row(photos: GalleryPhoto[], width = 1) {
    if (photos.length === 1) return single(photos[0])
    const ratios = photos.map(aspect)
    const total = ratios.reduce((sum, ratio) => sum + ratio, 0)
    const stack = Math.max(...ratios) / Math.min(...ratios) > 2.5
    const triple = photos.length === 3
    const style = {
      '--photo-columns': columns(photos),
      '--photo-narrow-columns': stack ? 'minmax(0, 1fr)' : columns(triple ? photos.slice(0, 2) : photos),
    } as CSSProperties
    return (
      <div className="photo-row" style={style}>
        {photos.map((photo, index) => {
          const narrow = stack || (triple && index === 2) ? 1 : ratios[index] / (triple ? ratios[0] + ratios[1] : total)
          return tile(photo, sizesFor(width * ratios[index] / total, narrow, ratios[index] < 1 ? ratios[index] : 0))
        })}
      </div>
    )
  }

  function pairings(photos: GalleryPhoto[]) {
    if (!photos.length) return null
    if (photos.length === 4 && aspect(photos[0]) < 1 && photos.slice(1).every(photo => aspect(photo) >= 1)) {
      const [portrait, first, second, wide] = photos
      const top = aspect(first) + aspect(second)
      const side = 1 / (1 / top + 1 / aspect(wide))
      const share = aspect(portrait) / (aspect(portrait) + side)
      const gapAdjustment = share * (side * (1 - 1 / top) - 1)
      return (
        <div className="photo-pairings-portrait" style={{
          '--photo-portrait-column': `calc(${share * 100}% + var(--photo-gap) * ${gapAdjustment})`,
        } as CSSProperties}>
          {tile(portrait, sizesFor(share, 1, aspect(portrait)))}
          <div className="photo-group">
            {row([first, second], 1 - share)}
            {tile(wide, sizesFor(1 - share, 1))}
          </div>
        </div>
      )
    }
    if (photos.length === 3 && photos.every(photo => aspect(photo) >= 1)) return row(photos)
    return <>{row(photos.slice(0, 2))}{photos.length > 2 && row(photos.slice(2))}</>
  }

  return (
    <>
      <div className="photo-mosaic">
        {Array.from({ length: Math.ceil(photos.length / 5) }, (_, groupIndex) => {
          const [lead, ...tiles] = photos.slice(groupIndex * 5, groupIndex * 5 + 5)
          return (
            <div key={lead.key} className="photo-group">
              {single(lead, groupIndex === 0, true)}
              {pairings(tiles)}
            </div>
          )
        })}
      </div>
      <dialog
        ref={dialog}
        className="photo-viewer"
        aria-label="Full-screen photo"
        onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}
        onClose={() => {
          setActive(null)
          opener.current?.focus({ preventScroll: true })
        }}
      >
        <button className="photo-close" type="button" onClick={() => dialog.current?.close()} autoFocus aria-label="Close photo">×</button>
        {active && (
          <div className="photo-detail" style={{ backgroundImage: `url(${active.blur})`, aspectRatio: active.width / active.height }}>
            {failed ? <p role="status">This photo could not load.</p> : (
              <Image unoptimized src={fileUrl(slug, active, 'detail')} alt={active.alt}
                width={active.width} height={active.height} loading="eager" onError={() => setFailed(true)} />
            )}
          </div>
        )}
      </dialog>
    </>
  )
}
