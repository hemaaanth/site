import Image from 'next/image'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import type { GalleryPhoto, GalleryTile } from '../../lib/photos'

function columns(tiles: GalleryTile[]) {
  return tiles.map(tile => `minmax(0, ${tile.ratio}fr)`).join(' ')
}

function sizesFor(wide = 1, narrow = 1) {
  const size = (share: number) => `calc(min(100vw - 3rem, 46rem) * ${share.toFixed(4)})`
  return `(max-width: 599px) ${size(narrow)}, (min-width: 1024px) calc(min(100vw - 4rem, 62rem) * ${wide.toFixed(4)}), ${size(wide)}`
}

function veil(teaser?: string) {
  if (!teaser) return undefined
  const cells = teaser.match(/.{3}/g).map((color, index) =>
    `<rect x="${index % 4}" y="${Math.floor(index / 4)}" width="1" height="1" fill="#${color}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4" preserveAspectRatio="none"><filter id="s" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation=".7" edgeMode="duplicate"/></filter><g filter="url(#s)">${cells}</g></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

function fileUrl(slug: string, photo: GalleryPhoto, variant: number | 'detail') {
  return `/api/photos/${slug}/${photo.fileKey}/${variant}`
}

function PhotoPreview({ slug, photo, sizes, eager }: { slug: string; photo: GalleryPhoto; sizes: string; eager: boolean }) {
  const [loaded, setLoaded] = useState(false)
  const source = fileUrl(slug, photo, photo.widths[Math.min(1, photo.widths.length - 1)])
  return (
    <picture data-loaded={loaded || undefined}>
      <source srcSet={photo.widths.map(width => `${fileUrl(slug, photo, width)} ${width}w`).join(', ')} sizes={eager ? sizes : `auto, ${sizes}`} />
      <Image unoptimized src={source} alt={photo.alt} width={photo.width} height={photo.height}
        loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} onLoad={() => setLoaded(true)} />
    </picture>
  )
}

function viewerVariant(photo: GalleryPhoto, preview: HTMLImageElement | null) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const height = window.visualViewport?.height ?? window.innerHeight
  const width = Math.min(window.innerWidth - 2 * rem, (height - 5.75 * rem) * photo.ratio)
  const pixels = Math.min(photo.width, Math.ceil(width * window.devicePixelRatio))
  const variant = photo.widths.find(size => size >= pixels) ?? 'detail'
  const loadedWidth = Number(preview?.currentSrc.split('/').at(-1))
  if (variant !== 'detail' && preview?.complete && preview.naturalWidth && loadedWidth >= variant) return null
  return variant
}

type DetailRequest = { key: string; abort: AbortController; url?: string; result: Promise<string | null> }

function release(request: DetailRequest | null) {
  request?.abort.abort()
  if (request?.url) URL.revokeObjectURL(request.url)
}

function shouldWarmDetail() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  return !connection?.saveData && !['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '') &&
    !window.matchMedia('(prefers-reduced-data: reduce)').matches
}

export default function PhotoGallery({ slug, tiles, locked, rounded, gap = 8, children }: {
  slug: string; tiles: GalleryTile[]; locked: boolean; rounded?: boolean; gap?: 2 | 4 | 8; children?: ReactNode
}) {
  const [active, setActive] = useState<GalleryPhoto | null>(null)
  const [detail, setDetail] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const request = useRef<DetailRequest | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  useEffect(() => {
    if (locked) dialog.current?.close()
    return () => {
      clearTimeout(timer.current)
      release(request.current)
      request.current = null
    }
  }, [locked])

  function loadDetail(photo: GalleryPhoto, variant: number | 'detail') {
    const url = fileUrl(slug, photo, variant)
    if (request.current?.key === url) return request.current
    release(request.current)
    const abort = new AbortController()
    const entry: DetailRequest = {
      key: url, abort,
      result: fetch(url, { mode: 'same-origin', redirect: 'error', signal: abort.signal })
        .then(async response => {
          if (!response.ok) return null
          const blob = await response.blob()
          if (abort.signal.aborted) return null
          entry.url = URL.createObjectURL(blob)
          const image = new window.Image()
          image.src = entry.url
          await image.decode()
          return abort.signal.aborted ? null : entry.url
        }).catch(() => null),
    }
    request.current = entry
    return entry
  }

  function warmDetail(photo: GalleryPhoto, button: HTMLButtonElement, delay = 80) {
    if (!shouldWarmDetail() || dialog.current?.open) return
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      const variant = viewerVariant(photo, button.querySelector('img'))
      if (variant === null) return
      const entry = loadDetail(photo, variant)
      if (!await entry.result && request.current === entry && !dialog.current?.open) {
        release(entry)
        request.current = null
      }
    }, delay)
  }

  function cancelWarm() { clearTimeout(timer.current) }

  function openPhoto(photo: GalleryPhoto, button: HTMLButtonElement) {
    if (!dialog.current || !canvas.current) return
    cancelWarm()
    opener.current = button
    const preview = button.querySelector('img')
    const surface = canvas.current
    const width = Number(preview?.currentSrc.split('/').at(-1))
    surface.width = 1
    surface.height = 1
    if (preview?.complete && preview.naturalWidth) {
      surface.width = photo.widths.includes(width) ? width : preview.naturalWidth
      surface.height = Math.round(surface.width * preview.naturalHeight / preview.naturalWidth)
      surface.getContext('2d')?.drawImage(preview, 0, 0, surface.width, surface.height)
    }
    setFailed(false)
    setDetail(null)
    setActive(photo)
    dialog.current.autofocus = true
    dialog.current.showModal()
    dialog.current.focus({ preventScroll: true })
    const variant = viewerVariant(photo, preview)
    if (variant === null) return
    const entry = loadDetail(photo, variant)
    void entry.result.then(url => {
      if (request.current !== entry) return
      if (!url) {
        release(entry)
        request.current = null
      }
      if (!dialog.current?.open) return
      setDetail(url)
      setFailed(!url)
    })
  }

  function tile(item: GalleryTile, sizes: string, eager = false) {
    const photo = !locked && 'fileKey' in item ? item as GalleryPhoto : null
    return (
      <button
        key={item.tileKey}
        type="button"
        className={rounded ? "photo-tile media-frame" : "photo-tile"}
        data-tile={item.tileKey}
        data-portrait={item.ratio < 1 || undefined}
        style={{ '--photo-ratio': item.ratio, '--photo-veil': veil(item.teaser) } as CSSProperties}
        disabled={!photo}
        aria-label={photo ? `Open photo: ${photo.alt}` : undefined}
        aria-haspopup={photo ? 'dialog' : undefined}
        onClick={photo ? event => openPhoto(photo, event.currentTarget) : undefined}
        onPointerEnter={photo ? event => {
          if (event.pointerType === 'mouse' && window.matchMedia('(hover: hover) and (pointer: fine)').matches) warmDetail(photo, event.currentTarget)
        } : undefined}
        onPointerDown={photo ? event => {
          if (event.pointerType === 'mouse' && event.button === 0) warmDetail(photo, event.currentTarget, 0)
        } : undefined}
        onPointerLeave={cancelWarm}
        onFocus={photo ? event => { if (event.currentTarget.matches(':focus-visible')) warmDetail(photo, event.currentTarget) } : undefined}
        onBlur={cancelWarm}
      >
        {photo && <PhotoPreview slug={slug} photo={photo} sizes={sizes} eager={eager} />}
      </button>
    )
  }

  function single(item: GalleryTile, eager = false, lead = false) {
    return (
      <div key={item.tileKey} className={lead ? 'photo-lead' : 'photo-single'}>
        {tile(item, sizesFor(1, 1), eager)}
      </div>
    )
  }

  function row(items: GalleryTile[], width = 1) {
    if (items.length === 1) return single(items[0])
    const ratios = items.map(item => item.ratio)
    const total = ratios.reduce((sum, ratio) => sum + ratio, 0)
    const triple = items.length === 3
    if (!triple && Math.min(...ratios) / total < 0.29) return items.map(item => single(item))
    const pair = items.slice(0, 2)
    const pairTotal = ratios[0] + ratios[1]
    const stack = Math.min(ratios[0], ratios[1]) / pairTotal < 0.46
    const style = {
      '--photo-columns': columns(items),
      '--photo-narrow-columns': stack ? 'minmax(0, 1fr)' : columns(pair),
    } as CSSProperties
    return (
      <div className="photo-row" style={style}>
        {items.map((item, index) => {
          const narrow = stack || (triple && index === 2) ? 1 : ratios[index] / pairTotal
          return tile(item, sizesFor(width * ratios[index] / total, narrow))
        })}
      </div>
    )
  }

  function pairings(items: GalleryTile[]) {
    if (!items.length) return null
    if (items.length === 4 && items[0].ratio < 1 && items.slice(1).every(item => item.ratio >= 1)) {
      const [portrait, first, second, wide] = items
      const top = first.ratio + second.ratio
      const side = 1 / (1 / top + 1 / wide.ratio)
      const share = portrait.ratio / (portrait.ratio + side)
      const smallest = Math.min(share, (1 - share) * Math.min(first.ratio, second.ratio) / top)
      if (smallest >= 0.29) {
        // Account for the vertical and horizontal gutters so both columns end together.
        const gutterCorrection = share * (side * (1 - 1 / top) - 1)
        return (
          <div className="photo-pairings-portrait" style={{
            '--photo-portrait-column': `calc(${share * 100}% + var(--photo-gap) * ${gutterCorrection})`,
          } as CSSProperties}>
            {tile(portrait, sizesFor(share, 1))}
            <div className="photo-group">
              {row([first, second], 1 - share)}
              {tile(wide, sizesFor(1 - share, 1))}
            </div>
          </div>
        )
      }
    }
    if (items.length === 3 && Math.min(...items.map(item => item.ratio)) /
      items.reduce((sum, item) => sum + item.ratio, 0) >= 0.27) return row(items)
    return <>{row(items.slice(0, 2))}{items.length > 2 && row(items.slice(2))}</>
  }

  return (
    <>
      <div className="photo-stage" style={{ '--photo-gap': `${gap}px` } as CSSProperties}>
        <div className="photo-mosaic" aria-hidden={locked || undefined}>
          {Array.from({ length: Math.ceil(tiles.length / 5) }, (_, groupIndex) => {
            const [lead, ...rest] = tiles.slice(groupIndex * 5, groupIndex * 5 + 5)
            return (
              <div key={lead.tileKey} className="photo-group">
                {single(lead, groupIndex === 0, true)}
                {pairings(rest)}
              </div>
            )
          })}
        </div>
        {children}
        {!locked && !tiles.length && <p>This gallery has no photos yet.</p>}
      </div>
      <dialog
        ref={dialog}
        tabIndex={-1}
        className="photo-viewer"
        aria-label="Full-screen photo"
        onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}
        onClose={() => {
          setActive(null)
          setDetail(null)
          canvas.current?.getContext('2d')?.clearRect(0, 0, canvas.current.width, canvas.current.height)
          opener.current?.focus({ preventScroll: true })
          cancelWarm()
        }}
      >
        <button className="photo-close" type="button" onClick={() => dialog.current?.close()} aria-label="Close photo">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeLinecap="round">
            <path d="m4 4 10 10M14 4 4 14" />
          </svg>
        </button>
        <div className="photo-detail" hidden={locked || !active}
          style={{ '--photo-ratio': active?.ratio ?? 1, '--photo-veil': veil(active?.teaser) } as CSSProperties}>
          <canvas ref={canvas} role="img" aria-label={active?.alt} />
          {detail && active && !locked && <Image unoptimized src={detail} alt="" width={active.width} height={active.height}
            onLoad={event => { event.currentTarget.dataset.ready = 'true' }} />}
          {failed && <p role="status">The full-size photo could not load.</p>}
        </div>
      </dialog>
    </>
  )
}
