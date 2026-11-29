import type { NextApiRequest, NextApiResponse } from 'next'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream } from 'node:stream/web'

import { maxPhotoBytes, photoKeyPattern, photoObjectKey } from '../../../../../lib/photo-format.mjs'
import { photoAccess, setPhotoHeaders, storedPhoto } from '../../../../../lib/photos'

export default async function handler(request: NextApiRequest, response: NextApiResponse) {
  setPhotoHeaders(response)
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD')
    return response.status(405).end()
  }
  const { slug, photo, variant } = request.query
  if (typeof photo !== 'string' || !photoKeyPattern.test(photo) ||
      typeof variant !== 'string' || !/^(?:detail|[1-9][0-9]{0,3})$/.test(variant)) {
    return response.status(404).end()
  }

  const access = await photoAccess(slug, request.cookies, 'asset', photo)
  if (access.state === 'unavailable') return response.status(503).end()
  if (access.state !== 'allowed') return response.status(404).end()
  const stored = storedPhoto(access.gallery, photo, variant)
  if (!stored) return response.status(404).end()

  try {
    const upstream = await access.settings.storage(photoObjectKey(access.gallery._id, stored.asset, variant), {
      method: request.method,
    })
    const length = Number(upstream.headers.get('content-length'))
    if (upstream.status !== 200 || upstream.headers.get('content-type') !== 'image/webp' ||
        !Number.isSafeInteger(length) || length < 1 || length > maxPhotoBytes) {
      await upstream.body?.cancel()
      return response.status(upstream.status === 404 ? 404 : 503).end()
    }
    if (request.method === 'GET' && !upstream.body) return response.status(503).end()
    response.setHeader('Content-Length', length)
    response.setHeader('Content-Type', 'image/webp')
    if (request.method === 'HEAD') return response.status(200).end()
    await pipeline(Readable.fromWeb(upstream.body as ReadableStream), response)
  } catch {
    if (!response.headersSent && !response.destroyed) {
      response.removeHeader('Content-Length')
      response.removeHeader('Content-Type')
      response.status(503).end()
    }
  }
}
