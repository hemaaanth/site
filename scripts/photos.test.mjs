import assert from 'node:assert/strict'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import sharp from 'sharp'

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
  assert.equal((await get('/photos/unconfigured-ridge')).status, 503)
  assert.equal((await get(image('unconfigured-ridge'))).status, 503)

  const mixed = await get('/photos/mountain-light', { headers: { Accept: 'text/markdown' } })
  assert.equal(mixed.status, 200)
  privateHeaders(mixed)
  const mixedHtml = await mixed.text()
  assert.match(mixed.headers.get('content-type') ?? '', /text\/html/)
  assert.match(mixedHtml, /photo-pairings-portrait/)
  assert.match(mixedHtml, /data-portrait="true"[^>]*--photo-ratio:0\.6666666666666666;/)
  assert.match(mixedHtml, /srcSet=.*?320w.*?1920w/i)
  assert.match(mixedHtml, /loading="lazy"/)
  assert.match(mixedHtml, /data:image\/webp;base64,/)
  assert.doesNotMatch(mixedHtml, /\/detail|cloudflarestorage|fixture-rev-1|photo-fixture-not-a-real-token/)
  assert.equal((await get('/api/markdown?path=/photos/mountain-light')).status, 400)
  const wideHtml = await (await get('/photos/long-horizons')).text()
  assert.equal((wideHtml.match(/class="photo-lead"/g) ?? []).length, 2)
  assert.doesNotMatch(wideHtml, /photo-pairings-portrait/)
  assert.equal((wideHtml.match(/--photo-ratio:2\.857142857142857;/g) ?? []).length, 9)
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
  assert.match(lockedHtml, /Gallery password/)
  assert.doesNotMatch(lockedHtml, /Private ridge names|Confidential fixture photo|data:image|\/detail/)
  const dataPath = `/_next/data/${buildId}/photos/locked-ridge.json`
  const lockedData = await get(dataPath)
  assert.equal(lockedData.status, 200)
  privateHeaders(lockedData)
  assert.deepEqual((await lockedData.json()).pageProps, { state: 'locked', slug: 'locked-ridge' })
  for (const variant of [...galleries['locked-ridge'].photos[0].widths, 'detail']) {
    const response = await get(image('locked-ridge', variant))
    assert.equal(response.status, 404)
    privateHeaders(response)
  }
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
  assert.match(await (await get('/photos/locked-ridge', granted)).text(), /Private ridge names/)
  const grantedData = await get(dataPath, granted)
  privateHeaders(grantedData)
  assert.equal((await grantedData.json()).pageProps.state, 'allowed')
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
