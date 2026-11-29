import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'

import type { GalleryPhoto } from '../../lib/photos'

const wideSizes = '(min-width: 896px) 848px, calc(100vw - 48px)'
const halfSizes = '(min-width: 896px) 420px, calc((100vw - 56px) / 2)'
const thirdSizes = '(min-width: 896px) 292px, (min-width: 600px) 35vw, calc((100vw - 56px) / 2)'
const doubleSizes = '(min-width: 896px) 588px, (min-width: 600px) 70vw, calc((100vw - 56px) / 2)'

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
        aria-label={`Open photo: ${photo.alt}`}
        aria-haspopup="dialog"
        onClick={event => {
          opener.current = event.currentTarget
          setFailed(false)
          setActive(photo)
          dialog.current?.showModal()
        }}
        style={{ backgroundImage: `url(${photo.blur})` }}
      >
        <picture>
          <source srcSet={photo.widths.map(width => `${fileUrl(slug, photo, width)} ${width}w`).join(', ')} sizes={sizes} />
          <Image unoptimized src={source} alt={photo.alt} width={photo.width} height={photo.height}
            loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} />
        </picture>
      </button>
    )
  }

  return (
    <>
      <div className="photo-mosaic">
        {Array.from({ length: Math.ceil(photos.length / 5) }, (_, groupIndex) => {
          const [wide, ...tiles] = photos.slice(groupIndex * 5, groupIndex * 5 + 5)
          const portrait = tiles.length === 4 && tiles[0].height > tiles[0].width
          return (
            <div key={wide.key} className="photo-group">
              <div className="photo-lead">{tile(wide, wideSizes, groupIndex === 0)}</div>
              {tiles.length > 0 && (
                <div className={`photo-pairings${portrait ? ' photo-pairings-portrait' : ''}`}>
                  {tiles.map((photo, index) => tile(photo, portrait ? (index === 3 ? doubleSizes : thirdSizes) : halfSizes))}
                </div>
              )}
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
