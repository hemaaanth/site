import type { GetServerSideProps } from 'next'
import { useRouter } from 'next/router'
import { useRef, useState, type FormEvent } from 'react'

import PhotoGallery from '../../components/PhotoGallery'
import PhotoPage from '../../components/PhotoPage'
import { galleryPhotos, photoAccess, setPhotoHeaders, type GalleryPhoto } from '../../lib/photos'

type Props = { state: 'locked'; slug: string } | { state: 'unavailable' } |
  { state: 'allowed'; slug: string; title: string; photos: GalleryPhoto[] }

const messages = {
  idle: 'Use the password shared with this gallery.',
  pending: 'Checking the password…',
  wrong: 'That password didn’t match.',
  limited: 'Too many tries. Wait a few minutes and try again.',
  input: 'Check the password and try again.',
  connection: 'Couldn’t connect. Open the gallery link directly and try again.',
  unavailable: 'Unlocking is unavailable right now. Try again later.',
  cookie: 'The gallery is still locked. Allow cookies and try again.',
}

function UnlockForm({ slug }: { slug: string }) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<keyof typeof messages>('idle')
  const pending = status === 'pending'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const password = new FormData(event.currentTarget).get('password')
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
        await router.replace(router.asPath, undefined, { scroll: false })
        setStatus('cookie')
        return
      }
      if (response.status === 401) {
        setStatus('wrong')
        input.current?.select()
        return
      }
      setStatus(response.status === 429 ? 'limited' : response.status === 400 ? 'input' :
        response.status >= 500 ? 'unavailable' : 'connection')
    } catch {
      setStatus('connection')
    }
  }

  return (
    <form onSubmit={submit} method="post" action={`/api/photos/${slug}/unlock`} className="photo-unlock">
      <label className="block text-sm" htmlFor="gallery-password">Gallery password</label>
      <div className="photo-unlock-controls">
        <input ref={input} id="gallery-password" type="password" name="password" autoComplete="current-password"
          className="rounded-lg border border-neutral-500/30 bg-transparent dark:border-neutral-700"
          aria-describedby="gallery-password-status" aria-invalid={status === 'wrong' || status === 'input'}
          onChange={() => { if (status === 'wrong' || status === 'input') setStatus('idle') }}
          maxLength={256} readOnly={pending} required />
        <button type="submit" className="link-share" aria-disabled={pending}>Unlock</button>
      </div>
      <p id="gallery-password-status" role="status" className="photo-unlock-status text-sm text-neutral-500 dark:text-silver-dark">
        {messages[status]}
      </p>
    </form>
  )
}

export default function GalleryPage(props: Props) {
  const title = props.state === 'allowed' ? props.title : 'Photos'
  return (
    <PhotoPage title={title}>
      {props.state === 'allowed' && <PhotoGallery key={props.slug} slug={props.slug} photos={props.photos} />}
      {props.state === 'locked' && <UnlockForm key={props.slug} slug={props.slug} />}
      {props.state === 'unavailable' && <p>This gallery is unavailable right now.</p>}
    </PhotoPage>
  )
}

export const getServerSideProps: GetServerSideProps<Props> = async ({ params, req, res }) => {
  setPhotoHeaders(res)
  const slug = params?.slug
  if (typeof slug !== 'string') return { notFound: true }
  const access = await photoAccess(slug, req.cookies, 'page')
  if (access.state === 'missing') return { notFound: true }
  if (access.state === 'locked') return { props: { state: 'locked', slug } }
  if (access.state === 'allowed') {
    const photos = galleryPhotos(access.gallery)
    if (photos) return { props: { state: 'allowed', slug, title: access.gallery.title, photos } }
  }
  res.statusCode = 503
  return { props: { state: 'unavailable' } }
}
