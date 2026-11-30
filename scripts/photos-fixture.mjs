import { spawn } from 'node:child_process'
import { createHash, randomBytes, scryptSync } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import http from 'node:http'
import https from 'node:https'
import { syncBuiltinESMExports } from 'node:module'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL, urlToHttpOptions } from 'node:url'
import sharp from 'sharp'

import { photoObjectKey } from '../lib/photo-format.mjs'
import { photoTeaser } from './photo-teaser.mjs'

const fixtureProject = 'mockphoto'
const fixtureAccount = '0'.repeat(32)
const fixtureBucket = 'fixture-photos'
const fixtureToken = 'photo-fixture-not-a-real-token'
const fixturePassword = 'fixture-password'
const fixtureDir = process.env.PHOTOS_FIXTURE_DIR

const titles = ['The valley at dawn', 'Light on the rock face', 'Clouds over the peaks',
  'Sunset through the trees', 'Blue water and rock', 'Mist over the ridge']
const palettes = [
  ['#bcccdd', '#f1d2ad', '#596d80', '#254345'], ['#e4bc9d', '#fdf1de', '#88675a', '#364434'],
  ['#adc4dd', '#eff4f7', '#728497', '#303b55'], ['#efc57b', '#fff4b6', '#71764d', '#263c31'],
  ['#93cddb', '#e2e9ce', '#647371', '#327965'], ['#bab4d1', '#eee9ec', '#867b99', '#433755'],
]

function sha(value) {
  return createHash('sha256').update(value).digest('hex')
}

function illustration(index, width, height) {
  const [sky, light, hill, foreground] = palettes[index]
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 900 560" preserveAspectRatio="none">
    <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${light}"/></linearGradient>
    <linearGradient id="hill" x2="0" y2="1"><stop stop-color="${hill}"/><stop offset="1" stop-color="${foreground}"/></linearGradient></defs>
    <rect width="900" height="560" fill="url(#sky)"/><circle cx="${130 + index * 102}" cy="109" r="56" fill="${light}" opacity=".9"/>
    <path d="M0 321L143 147l90 90L350 105l145 189 102-113 74 73 103-141L900 294V560H0Z" fill="${hill}" opacity=".52"/>
    <path d="M0 385L151 229l103 75 109-136L505 359l111-122 92 74 75-100 117 162v187H0Z" fill="url(#hill)"/>
    <path d="M0 460Q239 389 438 459T900 408V560H0Z" fill="${foreground}"/>
    <path d="M0 523Q288 453 525 495T900 459" fill="none" stroke="${light}" opacity=".4" stroke-width="4"/>
    ${Array.from({ length: 38 }, (_, tree) => `<path d="M${tree * 25 - 10} ${479 + tree * 19 % 44}l14 ${-32 - tree * 7 % 76} 13 ${32 + tree * 7 % 76}Z" fill="${foreground}"/>`).join('')}
    </svg>`)
}

async function prepare(directory) {
  await mkdir(directory, { mode: 0o700 })
  const documents = {}
  const karaokeRatios = [2.403, 0.986, 1.295, 1.405, 1.459, 1.467, 1.339, 1.547]
  const birthdayRatios = [1.401, 1.498, 1.117, 1.215]
  for (const [slug, title, access] of [
    ['mountain-light', 'Mountain light', 'public'], ['long-horizons', 'Long horizons', 'public'],
    ['locked-ridge', 'Private ridge names', 'locked'], ['birthday-ridge', 'Birthday ridge', 'locked'],
    ['other-ridge', 'Other private ridge', 'locked'],
    ['empty-ridge', 'Empty private ridge', 'locked'],
    ['unconfigured-ridge', 'Do not expose this title', 'locked'], ['unpublished', 'An unpublished ridge', 'public'],
  ]) {
    const id = `${slug === 'unpublished' ? 'drafts.' : ''}gallery.${slug}`
    const gallery = { _id: id, _rev: 'fixture-rev-1', title, access, photos: [] }
    const count = slug === 'mountain-light' ? 6 : slug === 'long-horizons' ? 9 :
      slug === 'locked-ridge' ? karaokeRatios.length :
      slug === 'birthday-ridge' ? birthdayRatios.length : slug === 'empty-ridge' ? 0 : 1
    for (let index = 0; index < count; index++) {
      const portrait = slug === 'mountain-light' && index === 1
      const width = portrait ? 1200 : 2400
      const height = portrait ? 1800 : slug === 'long-horizons' ? 840 :
        slug === 'locked-ridge' ? Math.round(width / karaokeRatios[index]) :
        slug === 'birthday-ridge' ? Math.round(width / birthdayRatios[index]) : 1100
      const asset = sha(`${id}/${index}`)
      const key = sha(`${id}/key/${index}`).slice(0, 32)
      const widths = [320, 640, 960, Math.min(1280, width), ...width > 1920 ? [1920] : []]
      const original = sharp(illustration(index % titles.length, width, height))
      const blur = await original.clone().resize({ width: 24, withoutEnlargement: true }).webp().toBuffer()
      const teaser = slug === 'other-ridge' ? `data:image/webp;base64,${blur.toString('base64')}` :
        await photoTeaser(original)
      gallery.photos.push({ _key: key, asset, width, height, widths,
        alt: access === 'locked' ? 'Confidential fixture photo' : titles[index % titles.length],
        blur: `data:image/webp;base64,${blur.toString('base64')}`,
        ...(slug === 'mountain-light' ? {} : { teaser }) })
      if (id.startsWith('drafts.')) continue
      await mkdir(join(directory, 'objects', 'photos', id, asset), { recursive: true })
      for (const variant of [...widths, 'detail']) {
        const data = await original.clone().resize({ width: variant === 'detail' ? width : variant })
          .webp({ quality: variant === 'detail' ? 90 : 80 }).toBuffer()
        await writeFile(join(directory, 'objects', photoObjectKey(id, asset, variant)), data)
      }
    }
    documents[slug] = gallery
  }
  await mkdir(join(directory, 'attempts'))
  const passwords = Object.fromEntries(['locked-ridge', 'birthday-ridge', 'other-ridge', 'mountain-light', 'empty-ridge'].map(slug => {
    const salt = randomBytes(16)
    const password = slug === 'mountain-light' ? ` ${fixturePassword} ` : fixturePassword
    return [slug, `${salt.toString('hex')}.${scryptSync(password, salt, 32).toString('hex')}`]
  }))
  await writeFile(join(directory, 'galleries.json'), JSON.stringify(documents))
  await writeFile(join(directory, 'local-auth.json'), JSON.stringify({
    session: randomBytes(32).toString('base64url'),
    passwords,
  }), { mode: 0o600 })
  console.log('Disposable photo fixtures prepared.')
}

async function serviceFetch(input, options) {
  const request = new Request(input, options)
  const url = new URL(request.url)
  if (url.hostname === `${fixtureProject}.api.sanity.io` || url.hostname === `${fixtureProject}.apicdn.sanity.io`) {
    if (!url.pathname.includes('/data/query/')) return new Response(null, { status: 403 })
    const parameters = request.method === 'POST' ? await request.json() : null
    const query = parameters?.query ?? url.searchParams.get('query') ?? ''
    const param = name => parameters?.params?.[name] ?? JSON.parse(url.searchParams.get(`$${name}`) ?? 'null')
    if (!query.includes('"photoGallery"')) return Response.json({ result: [], ms: 0 })
    if (request.headers.get('authorization') !== `Bearer ${fixtureToken}` ||
        url.hostname !== `${fixtureProject}.api.sanity.io` || !query.includes('path("gallery.*")')) {
      return new Response(null, { status: 403 })
    }
    const galleries = JSON.parse(await readFile(join(fixtureDir, 'galleries.json'), 'utf8'))
    const entry = galleries[param('slug')]
    if (!entry || !entry._id.startsWith('gallery.')) return Response.json({ result: [], ms: 0 })
    const mode = param('mode')
    const key = param('key')
    const { photos, ...gallery } = entry
    if (mode === 'page') gallery.photos = photos.map(({ _key, width, height, widths, teaser, alt }) =>
      ({ _key, width, height, widths, teaser, alt }))
    if (mode === 'asset') gallery.photos = photos.filter(photo => photo._key === key)
    return Response.json({ result: [gallery], ms: 0 })
  }

  if (url.hostname === `${fixtureAccount}.r2.cloudflarestorage.com`) {
    if (!request.headers.get('authorization')?.startsWith('AWS4-HMAC-SHA256 Credential=fixture/')) {
      return new Response(null, { status: 403 })
    }
    const rate = url.pathname.match(/^\/fixture-photos\/photo-attempts\/([A-Za-z0-9_-]{43})\/([0-4])$/)
    if (rate && request.method === 'PUT' && request.headers.get('If-None-Match') === '*') {
      try {
        await writeFile(join(fixtureDir, 'attempts', `${rate[1]}-${rate[2]}`), '', { flag: 'wx' })
        return new Response(null, { status: 200 })
      } catch (error) {
        return new Response(null, { status: error.code === 'EEXIST' ? 412 : 500 })
      }
    }
    const object = url.pathname.match(/^\/fixture-photos\/(photos\/gallery\.[a-z0-9-]+\/[a-f0-9]{64}\/(?:[0-9]+|detail)\.webp)$/)
    if (!object || !['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 404 })
    if (object[1].endsWith('/detail.webp') && process.env.PHOTOS_FIXTURE_DETAIL_DELAY_MS) {
      await delay(Number(process.env.PHOTOS_FIXTURE_DETAIL_DELAY_MS))
    }
    try {
      const data = await readFile(join(fixtureDir, 'objects', object[1]))
      return new Response(request.method === 'HEAD' ? null : data, {
        headers: { 'Content-Type': 'image/webp', 'Content-Length': data.length },
      })
    } catch {
      return new Response(null, { status: 404 })
    }
  }

  if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return originalFetch(request)
  return new Response(null, { status: 503 })
}

const originalFetch = globalThis.fetch.bind(globalThis)
if (fixtureDir) {
  globalThis.fetch = serviceFetch
  const adapter = http.createServer(async (request, response) => {
    try {
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      const result = await serviceFetch(`https://${request.headers.host}${request.url}`, {
        method: request.method, headers: request.headers,
        ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
      })
      response.writeHead(result.status, Object.fromEntries(result.headers))
      response.end(Buffer.from(await result.arrayBuffer()))
    } catch {
      response.writeHead(503).end()
    }
  })
  await new Promise((ready, fail) => adapter.once('error', fail).listen(0, '127.0.0.1', ready))
  adapter.unref()
  const httpsRequest = https.request
  https.request = function (input, options, callback) {
    const request = typeof input === 'string' || input instanceof URL
      ? { ...urlToHttpOptions(new URL(input)), ...options } : input
    const hostname = request.hostname || request.host || 'localhost'
    if (['127.0.0.1', 'localhost', '::1'].includes(hostname)) return httpsRequest.apply(this, arguments)
    return http.request({
      hostname: '127.0.0.1', port: adapter.address().port, method: request.method,
      path: request.path, headers: { ...request.headers, host: hostname },
    }, typeof options === 'function' ? options : callback)
  }
  syncBuiltinESMExports()
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [command, path] = process.argv.slice(2)
  const workspace = path && relative(process.cwd(), path)
  if (!path || !isAbsolute(path) || !workspace?.startsWith('../') || !['prepare', 'dev', 'build', 'start'].includes(command)) {
    console.error('Usage: node scripts/photos-fixture.mjs prepare|dev|build|start /absolute/path/outside/checkout')
    process.exitCode = 1
  } else if (command === 'prepare') {
    await prepare(path)
  } else {
    const { session, passwords } = JSON.parse(await readFile(join(path, 'local-auth.json'), 'utf8'))
    const origin = process.env.BB_PREVIEW_URL || process.env.PHOTOS_FIXTURE_ORIGIN || 'https://fixture.invalid'
    const child = spawn('npm', ['run', command, ...(command === 'build' ? [] : ['--', '--port', process.env.PORT || '3000'])], {
      stdio: 'inherit',
      env: {
        PATH: process.env.PATH, HOME: process.env.HOME, NEXT_TELEMETRY_DISABLED: '1',
        PHOTOS_FIXTURE_DETAIL_DELAY_MS: process.env.PHOTOS_FIXTURE_DETAIL_DELAY_MS ?? '',
        NODE_OPTIONS: `--import=${import.meta.url}`, PHOTOS_FIXTURE_DIR: path,
        NEXT_PUBLIC_SANITY_PROJECT_ID: fixtureProject, NEXT_PUBLIC_SANITY_DATASET: 'mock',
        HARDCOVER_USERNAME: 'fixture', PHOTOS_SANITY_READ_TOKEN: fixtureToken,
        PHOTOS_ORIGIN: origin, PHOTOS_SESSION_SECRET: session, PHOTOS_PASSWORD_HASHES: JSON.stringify(passwords),
        PHOTOS_R2_ACCOUNT_ID: fixtureAccount, PHOTOS_R2_BUCKET: fixtureBucket,
        PHOTOS_R2_ACCESS_KEY_ID: 'fixture', PHOTOS_R2_SECRET_ACCESS_KEY: 'fixture',
      },
    })
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => child.kill(signal))
    child.once('exit', code => { process.exitCode = code ?? 1 })
  }
}
