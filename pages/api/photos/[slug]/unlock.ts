import type { NextApiRequest, NextApiResponse } from 'next'

import { photoAccess, setPhotoHeaders, unlockGallery } from '../../../../lib/photos'

export const config = { api: { bodyParser: { sizeLimit: '2kb' } } }

export default async function handler(request: NextApiRequest, response: NextApiResponse) {
  setPhotoHeaders(response)
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    return response.status(405).end()
  }
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') return response.status(415).end()
  const { slug } = request.query
  const password: unknown = request.body?.password
  if (typeof slug !== 'string' || typeof password !== 'string' || !password.length ||
      Buffer.byteLength(password) > 256) return response.status(400).end()

  const access = await photoAccess(slug, request.cookies, 'unlock')
  if (access.state === 'missing') return response.status(404).end()
  if (access.state === 'unavailable') return response.status(503).end()
  if (request.headers.origin !== access.settings.origin) return response.status(403).end()
  if (access.state === 'allowed') return response.status(204).end()
  try {
    const result = await unlockGallery(access, slug, password, request)
    if (result.status === 204) response.setHeader('Set-Cookie', result.cookie)
    if (result.status === 429) response.setHeader('Retry-After', result.retryAfter)
    return response.status(result.status).end()
  } catch {
    return response.status(503).end()
  }
}
