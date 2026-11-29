import { Lock, LockOpen } from 'lucide-react'
import type { GetServerSideProps } from 'next'
import { useRouter } from 'next/router'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import PhotoGallery from '../../components/PhotoGallery'
import PhotoPage from '../../components/PhotoPage'
import { galleryPhotos, galleryTiles, photoAccess, setPhotoHeaders, type GalleryPhoto, type GalleryTile } from '../../lib/photos'

type Props = { state: 'locked'; slug: string; title: string; tiles: GalleryTile[] } | { state: 'unavailable' } |
  { state: 'allowed'; slug: string; title: string; photos: GalleryPhoto[] }

const errors = {
  wrong: 'Incorrect password.',
  limited: 'Too many tries. Try again soon.',
  input: 'Check the password and try again.',
  connection: 'Could not connect. Try again.',
  unavailable: 'Unavailable right now. Try again later.',
  cookie: 'Allow cookies and try again.',
} as const

type UnlockStatus = 'idle' | 'pending' | 'opening' | keyof typeof errors

function UnlockForm({ slug, onReveal }: { slug: string; onReveal: (moveFocus: boolean) => void }) {
  const router = useRouter()
  const curtain = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<UnlockStatus>('idle')
  const opening = status === 'opening'
  const pending = status === 'pending' || opening
  const error = status in errors ? errors[status as keyof typeof errors] : ''

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const password = new FormData(form).get('password')
    setStatus('pending')
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let fade: Animation | undefined
    try {
      const response = await fetch(`/api/photos/${slug}/unlock`, {
        method: 'POST',
        mode: 'same-origin',
        referrerPolicy: 'same-origin',
        redirect: 'error',
        signal: AbortSignal.timeout(20_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (response.status === 204) {
        setStatus('opening')
        if (animate) {
          fade = curtain.current?.animate(
            [{ opacity: 1, offset: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 0, offset: 1 }],
            { duration: 360, fill: 'forwards', easing: 'ease-out' },
          )
          await fade?.finished
        }
        onReveal(form.contains(document.activeElement))
        await router.replace(router.asPath, undefined, { scroll: false })
        setStatus('cookie')
        return
      }
      if (response.status === 401) {
        setStatus('wrong')
        input.current?.focus()
        if (animate) {
          bar.current?.animate(
            [0, -5, 4, -2, 0].map(x => ({ transform: `translateX(${x}px)` })),
            { duration: 230, easing: 'ease-out' },
          )
        }
        return
      }
      setStatus(response.status === 429 ? 'limited' : response.status === 400 ? 'input' :
        response.status >= 500 ? 'unavailable' : 'connection')
    } catch {
      setStatus('connection')
    } finally {
      fade?.cancel()
    }
  }

  return (
    <div ref={curtain} className="photo-curtain" data-opening={opening || undefined}>
      <form
        onSubmit={submit}
        method="post"
        action={`/api/photos/${slug}/unlock`}
        className="photo-unlock"
        aria-labelledby="gallery-password-label"
        aria-busy={pending || undefined}
      >
        <label id="gallery-password-label" htmlFor="gallery-password" className="sr-only">
          Gallery password
        </label>
        <div ref={bar} className="photo-unlock-bar" data-error={error ? 'true' : undefined}>
          <input
            ref={input}
            id="gallery-password"
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="Password"
            aria-describedby={error ? 'gallery-password-status' : undefined}
            aria-invalid={status === 'wrong' || status === 'input'}
            onChange={() => { if (error) setStatus('idle') }}
            maxLength={256}
            readOnly={pending}
            required
          />
          <button type="submit" className="mx-btn mx-btn-accent" aria-disabled={pending}>
            <span className="photo-lock-icon" aria-hidden="true">
              <Lock size={15} />
              <LockOpen size={15} />
            </span>
            Unlock
          </button>
        </div>
        <p id="gallery-password-status" role="status" aria-live="polite" className="photo-unlock-error">
          {error}
        </p>
      </form>
    </div>
  )
}

export default function GalleryPage(props: Props) {
  const { query } = useRouter()
  const rounded = query.style === 'rounded'
  const gap = query.gap === '8' ? 8 : query.gap === '4' ? 4 : 2
  const wide = props.state === 'locked' ? props.tiles.length > 0 : props.state === 'allowed' && props.photos.length > 0
  const gallery = useRef<HTMLDivElement>(null)
  const restoreFocus = useRef(false)
  const title = props.state === 'unavailable' ? 'Photos' : props.title

  useEffect(() => {
    if (props.state === 'allowed' && restoreFocus.current) {
      restoreFocus.current = false
      gallery.current?.focus({ preventScroll: true })
    }
  }, [props.state])

  return (
    <PhotoPage title={title} gallery wide={wide}>
      {props.state === 'unavailable' ? <p>This gallery is unavailable right now.</p> : (
        <div ref={gallery} tabIndex={-1} role="region" aria-label="Photo gallery" key={props.slug}>
          <PhotoGallery gap={gap} rounded={rounded} slug={props.slug} tiles={props.state === 'allowed' ? props.photos : props.tiles} locked={props.state === 'locked'}>
            {props.state === 'locked' && <UnlockForm slug={props.slug} onReveal={moveFocus => { restoreFocus.current = moveFocus }} />}
          </PhotoGallery>
        </div>
      )}
    </PhotoPage>
  )
}

export const getServerSideProps: GetServerSideProps<Props> = async ({ params, req, res }) => {
  setPhotoHeaders(res)
  const slug = params?.slug
  if (typeof slug !== 'string') return { notFound: true }
  const access = await photoAccess(slug, req.cookies, 'page')
  if (access.state === 'missing') return { notFound: true }
  if (access.state === 'locked' || access.state === 'allowed') {
    const tiles = galleryTiles(access.gallery, access.settings.secret)
    if (tiles) {
      if (access.state === 'locked') return { props: { state: 'locked', slug, title: access.gallery.title, tiles } }
      const photos = galleryPhotos(access.gallery, tiles)
      if (photos) return { props: { state: 'allowed', slug, title: access.gallery.title, photos } }
    }
  }
  res.statusCode = 503
  return { props: { state: 'unavailable' } }
}
