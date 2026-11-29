import assert from 'node:assert/strict'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import sharp from 'sharp'

import { photoTeaserPattern } from '../lib/photo-format.mjs'

const base = process.env.PHOTOS_TEST_URL || 'http://127.0.0.1:3000'
const origin = process.env.PHOTOS_TEST_ORIGIN
const directory = process.env.PHOTOS_TEST_FIXTURE_DIR
assert.ok(origin && directory, 'Provide the fixture path and the preview origin.')

const manifestFile = join(directory, 'galleries.json')
const original = await readFile(manifestFile, 'utf8')
const galleries = JSON.parse(original)
const password = 'fixture-password'
const get = (path, options) => fetch(new URL(path, base), options)
const image = (slug, variant = 'detail') => `/api/photos/${slug}/${galleries[slug].photos[0]._key}/${variant}`
const unlock = (slug, value, requestOrigin = origin) => get(`/api/photos/${slug}/unlock`, {
  method: 'POST', headers: { Origin: requestOrigin, 'Content-Type': 'application/json' },
  body: JSON.stringify({ password: value }),
})

function privateHeaders(response) {
  assert.match(response.headers.get('cache-control') ?? '', /private.*no-store/)
  assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/)
}

async function replaceFixture(content) {
  const replacement = `${manifestFile}.next`
  await writeFile(replacement, content)
  await rename(replacement, manifestFile)
}

test('photo routes protect HTML, page data, and all image variants', async () => {
  let buildId
  for (const path of ['/photos', '/photos/']) {
    const response = await get(path, { redirect: 'manual' })
    assert.equal(response.status, 200)
    const html = await response.text()
    assert.match(html, /<h1[^>]*>Photos<\/h1>/)
    assert.match(html, /class="list-container photo-page-content"/)
    assert.match(html, /<footer[^>]*>[\s\S]*href="\/colophon"/)
    assert.match(html, /Each photo gallery has its own link\. Some galleries require a password\./)
    assert.doesNotMatch(html, /<nav|Mountain light|Long horizons|Private ridge names/)
    assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/)
    buildId = JSON.parse(html.match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s)[1]).buildId
  }
  for (const path of ['/photos/unknown', '/photos/unpublished']) assert.equal((await get(path)).status, 404)
  const unconfigured = await get('/photos/unconfigured-ridge')
  assert.equal(unconfigured.status, 503)
  assert.doesNotMatch(await unconfigured.text(), /Do not expose this title/)
  assert.equal((await get(image('unconfigured-ridge'))).status, 503)

  const mixed = await get('/photos/mountain-light', { headers: { Accept: 'text/markdown' } })
  assert.equal(mixed.status, 200)
  privateHeaders(mixed)
  const mixedHtml = await mixed.text()
  assert.match(mixed.headers.get('content-type') ?? '', /text\/html/)
  assert.match(mixedHtml, /content-wide" data-layout-rule="hidden" data-layout-spacing="flush"/)
  assert.match(mixedHtml, /class="photo-tile media-frame"/)
  assert.match(mixedHtml, /--photo-gap:8px/)
  const rounded = await get('/photos/mountain-light?style=rounded&gap=4')
  const roundedHtml = await rounded.text()
  assert.match(roundedHtml, /class="photo-tile media-frame"/)
  assert.match(roundedHtml, /--photo-gap:4px/)
  const squareHtml = await (await get('/photos/mountain-light?style=square&gap=2')).text()
  assert.doesNotMatch(squareHtml, /class="photo-tile media-frame"/)
  assert.match(squareHtml, /--photo-gap:2px/)
  assert.match(mixedHtml, /data-portrait="true"[^>]*--photo-ratio:0\.6666666666666666/)
  assert.match(mixedHtml, /srcSet=.*?320w.*?1920w/i)
  assert.match(mixedHtml, /loading="lazy"/)
  assert.doesNotMatch(mixedHtml, /data:image\/webp;base64,/)
  assert.doesNotMatch(mixedHtml, /\/detail|cloudflarestorage|fixture-rev-1|photo-fixture-not-a-real-token/)
  assert.equal((await get('/api/markdown?path=/photos/mountain-light')).status, 400)
  const wideHtml = await (await get('/photos/long-horizons')).text()
  assert.equal((wideHtml.match(/class="photo-lead"/g) ?? []).length, 2)
  assert.doesNotMatch(wideHtml, /photo-pairings-portrait/)
  assert.equal((wideHtml.match(/--photo-ratio:2\.857142857142857(?=;|")/g) ?? []).length, 9)
  assert.match(wideHtml, /--photo-columns:(?:minmax\(0, 2\.857142857142857fr\) ?){3};--photo-narrow-columns:(?:minmax\(0, 2\.857142857142857fr\) ?){2}/)

  const indexAsset = await get(image('mountain-light', 320))
  assert.equal(indexAsset.status, 200)
  privateHeaders(indexAsset)
  assert.equal((await sharp(Buffer.from(await indexAsset.arrayBuffer())).metadata()).width, 320)
  const indexDetail = await get(image('mountain-light'))
  assert.equal(indexDetail.status, 200)
  assert.equal((await sharp(Buffer.from(await indexDetail.arrayBuffer())).metadata()).width, 2400)

  const locked = await get('/photos/locked-ridge')
  privateHeaders(locked)
  const lockedHtml = await locked.text()
  assert.match(lockedHtml, /<title[^>]*>Private ridge names<\/title>/)
  assert.match(lockedHtml, /<h1[^>]*>Private ridge names<\/h1>/)
  assert.match(lockedHtml, /Gallery password/)
  assert.match(lockedHtml, /<header[^>]*>[\s\S]*class="mx-search photo-unlock-compact-bar"[\s\S]*<\/header>/)
  assert.doesNotMatch(lockedHtml, /photo-curtain|photo-unlock-error/)
  assert.match(lockedHtml, /<a(?=[^>]*href="\/photos")(?=[^>]*aria-current="location")[^>]*>/)
  assert.match(await (await get('/about')).text(), /<a(?=[^>]*href="\/about")(?=[^>]*aria-current="page")[^>]*>/)
  assert.match(lockedHtml, /data:image\/svg\+xml/)
  assert.doesNotMatch(lockedHtml, /Confidential fixture photo|data:image\/webp|\/detail|srcSet=|photo-pairings-portrait/)
  const mobilePairColumns = /--photo-narrow-columns:minmax\(0, [0-9.]+fr\) minmax\(0, [0-9.]+fr\)/g
  assert.equal((lockedHtml.match(mobilePairColumns) ?? []).length, 2)
  const birthdayLockedHtml = await (await get('/photos/birthday-ridge')).text()
  assert.match(birthdayLockedHtml, /<title[^>]*>Birthday ridge<\/title>/)
  assert.match(birthdayLockedHtml, /<h1[^>]*>Birthday ridge<\/h1>/)
  assert.equal((birthdayLockedHtml.match(mobilePairColumns) ?? []).length, 0)
  assert.match(birthdayLockedHtml, /--photo-narrow-columns:minmax\(0, 1fr\)/)
  assert.doesNotMatch(birthdayLockedHtml, /Confidential fixture photo|data:image\/webp|\/detail|srcSet=/)
  const dataPath = `/_next/data/${buildId}/photos/locked-ridge.json`
  const lockedData = await get(dataPath)
  assert.equal(lockedData.status, 200)
  privateHeaders(lockedData)
  const lockedProps = (await lockedData.json()).pageProps
  assert.deepEqual(JSON.parse(lockedHtml.match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s)[1]).props.pageProps, lockedProps)
  assert.deepEqual(Object.keys(lockedProps).sort(), ['slug', 'state', 'tiles', 'title'])
  assert.equal(lockedProps.state, 'locked')
  assert.equal(lockedProps.title, 'Private ridge names')
  assert.equal(lockedProps.tiles.length, 8)
  for (const [index, { _key, asset, widths, width, height, teaser }] of galleries['locked-ridge'].photos.entries()) {
    const tile = lockedProps.tiles[index]
    assert.deepEqual(Object.keys(tile).sort(), ['ratio', 'teaser', 'tileKey'])
    assert.match(tile.tileKey, /^[\w-]{22}$/)
    assert.equal(tile.ratio, width / height)
    assert.equal(tile.teaser, teaser)
    assert.match(tile.teaser, photoTeaserPattern)
    for (const secret of [_key, asset, `/api/photos/locked-ridge/${_key}`]) assert.ok(!lockedHtml.includes(secret))
    for (const variant of [...widths, 'detail']) {
      const response = await get(`/api/photos/locked-ridge/${_key}/${variant}`)
      assert.equal(response.status, 404)
      privateHeaders(response)
    }
  }
  const malformed = (await (await get(`/_next/data/${buildId}/photos/other-ridge.json`)).json()).pageProps
  assert.deepEqual(Object.keys(malformed.tiles[0]).sort(), ['ratio', 'tileKey'])
  const emptyPath = `/_next/data/${buildId}/photos/empty-ridge.json`
  assert.deepEqual((await (await get(emptyPath)).json()).pageProps.tiles, [])
  const emptyUnlock = await unlock('empty-ridge', password)
  assert.equal(emptyUnlock.status, 204)
  assert.match(await (await get('/photos/empty-ridge', { headers: { Cookie: emptyUnlock.headers.get('set-cookie').split(';')[0] } })).text(), /This gallery has no photos yet/)
  assert.equal((await unlock('locked-ridge', password, 'https://other.invalid')).status, 403)
  assert.equal((await unlock('locked-ridge', password, 'null')).status, 403)
  const wrong = await unlock('locked-ridge', 'incorrect-fixture-password')
  assert.equal(wrong.status, 401)
  assert.equal(wrong.headers.get('set-cookie'), null)
  const correct = await unlock('locked-ridge', ` ${password}  `)
  assert.equal(correct.status, 204)
  privateHeaders(correct)
  const setCookie = correct.headers.get('set-cookie')
  assert.match(setCookie, /^__Host-photo-locked-ridge=.+; Path=\/; Max-Age=14400; Secure; HttpOnly; SameSite=Lax$/)
  const cookie = setCookie.split(';')[0]
  assert.equal((await get(image('locked-ridge'), { headers: { Cookie: `${cookie}x` } })).status, 404)
  const granted = { headers: { Cookie: cookie } }
  const grantedHtml = await (await get('/photos/locked-ridge', granted)).text()
  assert.match(grantedHtml, /<title[^>]*>Private ridge names<\/title>/)
  assert.match(grantedHtml, /<h1[^>]*>Private ridge names<\/h1>/)
  assert.equal((grantedHtml.match(mobilePairColumns) ?? []).length, 2)
  assert.equal((grantedHtml.match(/sizes="auto, \(max-width: 599px\) calc\(min\(100vw - 3rem, 46rem\) \* 0\.[0-9]{4}\)/g) ?? []).length, 4)
  const grantedData = await get(dataPath, granted)
  privateHeaders(grantedData)
  const grantedProps = (await grantedData.json()).pageProps
  assert.equal(grantedProps.state, 'allowed')
  assert.deepEqual(grantedProps.photos.map(({ tileKey, ratio, teaser }) => ({ tileKey, ratio, teaser })), lockedProps.tiles)
  const detail = await get(image('locked-ridge'), granted)
  assert.equal(detail.status, 200)
  privateHeaders(detail)
  assert.equal(detail.headers.get('content-type'), 'image/webp')
  assert.equal((await sharp(Buffer.from(await detail.arrayBuffer())).metadata()).width, 2400)
  assert.equal((await get(image('locked-ridge'), { ...granted, method: 'HEAD' })).status, 200)
  assert.equal((await get(`/_next/image?url=${encodeURIComponent(image('locked-ridge'))}&w=640&q=75`, granted)).status, 400)
  assert.equal((await get(image('other-ridge'), granted)).status, 404)
  assert.match(await (await get('/photos/other-ridge', granted)).text(), /Gallery password/)

  try {
    galleries['locked-ridge']._rev = 'fixture-rev-2'
    galleries['mountain-light'].access = 'locked'
    galleries['mountain-light']._rev = 'fixture-rev-2'
    await replaceFixture(JSON.stringify(galleries))
    assert.equal((await get(image('locked-ridge'), granted)).status, 404)
    assert.equal((await get(image('mountain-light'))).status, 404)
    assert.match(await (await get('/photos/mountain-light')).text(), /Gallery password/)
    assert.equal((await unlock('mountain-light', password)).status, 401)
    assert.equal((await unlock('mountain-light', ` ${password} `)).status, 204)
    const burst = await Promise.all(Array.from({ length: 6 }, () => unlock('other-ridge', 'incorrect')))
    assert.deepEqual(burst.map(response => response.status).sort(), [401, 401, 401, 401, 401, 429])
    assert.ok(Number(burst.find(response => response.status === 429).headers.get('retry-after')) > 0)
  } finally {
    await replaceFixture(original)
  }
})
