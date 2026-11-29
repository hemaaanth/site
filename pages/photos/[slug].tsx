import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import { useState, type FormEvent } from 'react'

import PhotoGallery from '../../components/PhotoGallery'
import { galleryPhotos, photoAccess, setPhotoHeaders, type GalleryPhoto } from '../../lib/photos'

type Props = { state: 'locked'; slug: string } | { state: 'unavailable' } |
  { state: 'allowed'; slug: string; title: string; photos: GalleryPhoto[] }

function UnlockForm({ slug }: { slug: string }) {
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const password = new FormData(form).get('password')
    setPending(true)
    setMessage('')
    try {
      const response = await fetch(`/api/photos/${slug}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (response.status === 204) {
        form.reset()
        window.location.reload()
        return
      }
      setMessage(response.status === 401 ? 'That password didn’t match.' :
        response.status === 429 ? 'Too many attempts. Wait a few minutes and try again.' :
        'Could not unlock this gallery. Try again.')
    } catch {
      setMessage('Could not unlock this gallery. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} method="post" action={`/api/photos/${slug}/unlock`} className="photo-unlock">
      <label htmlFor="gallery-password">Gallery password</label>
      <div>
        <input id="gallery-password" type="password" name="password" autoComplete="current-password" maxLength={256} required />
        <button type="submit" disabled={pending}>{pending ? 'Unlocking…' : 'Unlock'}</button>
      </div>
      <p role="status">{message}</p>
    </form>
  )
}

export default function GalleryPage(props: Props) {
  const title = props.state === 'allowed' ? props.title : 'Photos'
  return (
    <main className={`photo-page ph-no-capture ${props.state === 'allowed' ? '' : 'photo-page-compact'}`}>
      <Head>
        <title>{title}</title>
        <meta name="robots" content="noindex, nofollow, noarchive" />
      </Head>
      <h1>{title}</h1>
      {props.state === 'allowed' && <PhotoGallery key={props.slug} slug={props.slug} photos={props.photos} />}
      {props.state === 'locked' && <UnlockForm key={props.slug} slug={props.slug} />}
      {props.state === 'unavailable' && <p>This gallery is unavailable right now.</p>}
    </main>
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
