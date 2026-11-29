import type { GetServerSideProps } from 'next'
import { useRouter } from 'next/router'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import PhotoGallery from '../../components/PhotoGallery'
import PhotoPage from '../../components/PhotoPage'
import { galleryPhotos, galleryTiles, photoAccess, setPhotoHeaders, type GalleryPhoto, type GalleryTile } from '../../lib/photos'

type Props = { state: 'locked'; slug: string; tiles: GalleryTile[] } | { state: 'unavailable' } |
  { state: 'allowed'; slug: string; title: string; photos: GalleryPhoto[] }

const messages = {
  idle: 'Use the password shared with this gallery.',
  pending: 'Checking the password…',
  wrong: 'That password didn’t match.',
  limited: 'Too many tries. Try again in a few minutes.',
  input: 'Check the password and try again.',
  connection: 'Open the gallery link and try again.',
  unavailable: 'Can’t unlock right now. Try again later.',
  cookie: 'Allow cookies and try again.',
}

function UnlockForm({ slug, onReveal }: { slug: string; onReveal: (moveFocus: boolean) => void }) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<keyof typeof messages>('idle')
  const pending = status === 'pending'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const password = new FormData(form).get('password')
    setStatus('pending')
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
        onReveal(form.contains(document.activeElement))
        await router.replace(router.asPath, undefined, { scroll: false })
        setStatus('cookie')
        return
      }
      if (response.status === 401) {
        setStatus('wrong')
        input.current?.focus()
        return
      }
      setStatus(response.status === 429 ? 'limited' : response.status === 400 ? 'input' :
        response.status >= 500 ? 'unavailable' : 'connection')
    } catch {
      setStatus('connection')
    }
  }

  return (
    <div className="photo-curtain">
      <form onSubmit={submit} method="post" action={`/api/photos/${slug}/unlock`} className="photo-unlock" aria-labelledby="gallery-password-label">
        <label id="gallery-password-label" htmlFor="gallery-password">Gallery password</label>
        <div className="photo-unlock-controls">
          <input ref={input} id="gallery-password" type="password" name="password" autoComplete="current-password"
            placeholder="Enter password" aria-describedby="gallery-password-status" aria-invalid={status === 'wrong' || status === 'input'}
            onChange={() => { if (status === 'wrong' || status === 'input') setStatus('idle') }}
            maxLength={256} readOnly={pending} required />
          <button type="submit" className="link-share" aria-disabled={pending}>Unlock</button>
        </div>
        <p id="gallery-password-status" role="status" className="photo-unlock-status">{messages[status]}</p>
      </form>
    </div>
  )
}

export default function GalleryPage(props: Props) {
  const gallery = useRef<HTMLDivElement>(null)
  const restoreFocus = useRef(false)
  const title = props.state === 'allowed' ? props.title : 'Photos'

  useEffect(() => {
    if (props.state === 'allowed' && restoreFocus.current) {
      restoreFocus.current = false
      gallery.current?.focus({ preventScroll: true })
    }
  }, [props.state])

  return (
    <PhotoPage title={title} gallery>
      {props.state === 'unavailable' ? <p>This gallery is unavailable right now.</p> : (
        <div ref={gallery} tabIndex={-1} role="region" aria-label="Photo gallery" key={props.slug}>
          <PhotoGallery slug={props.slug} tiles={props.state === 'allowed' ? props.photos : props.tiles} locked={props.state === 'locked'}>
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
      if (access.state === 'locked') return { props: { state: 'locked', slug, tiles } }
      const photos = galleryPhotos(access.gallery, tiles)
      if (photos) return { props: { state: 'allowed', slug, title: access.gallery.title, photos } }
    }
  }
  res.statusCode = 503
  return { props: { state: 'unavailable' } }
}
