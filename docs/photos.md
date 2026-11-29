# Photo galleries

`/photos` is an unlisted landing page, not a directory. Share `/photos/<slug>` directly. Public galleries are readable by anyone with the link. Locked galleries require a separate password. Sanity Studio manages the title, slug, alt text, order, and access state. It does not store original photos or passwords.

## Service setup

Use Node 24 and npm 10.9.3. Run `npm ci`. Keep the existing site environment for the production build, including `NEXT_PUBLIC_SANITY_PROJECT_ID`, `NEXT_PUBLIC_SANITY_DATASET`, and `HARDCOVER_USERNAME`.

| Environment variable | Where to set it |
| --- | --- |
| `PHOTOS_SANITY_READ_TOKEN` | Server only. Use a Viewer token for the existing project and dataset. Do not use a `NEXT_PUBLIC_` prefix. |
| `PHOTOS_SANITY_WRITE_TOKEN` | Importer only. Use an Editor token from the same project. Do not deploy this token. |
| `PHOTOS_R2_ACCOUNT_ID`, `PHOTOS_R2_BUCKET` | Runtime and importer. Use a dedicated private bucket. Leave the public development URL and public custom domains disabled. |
| `PHOTOS_R2_ACCESS_KEY_ID`, `PHOTOS_R2_SECRET_ACCESS_KEY` | Runtime and importer. Limit each R2 token to this bucket. Runtime needs object reads and conditional writes for rate limiting. |
| `PHOTOS_ORIGIN` | Runtime only. The exact HTTPS origin visitors use, without a path. Use the preview origin for a preview deployment. |
| `PHOTOS_SESSION_SECRET` | Runtime only. Use 32 random bytes encoded as unpadded base64url. Changing it revokes every gallery session. |
| `PHOTOS_PASSWORD_HASHES` | Runtime only. JSON map of gallery slug to `salt.hash`. Leave it empty or `{}` if none are locked. |

Set a bucket lifecycle rule to expire `photo-attempts/` objects after one day. Unlocks reserve one of five slots per gallery and IP in each ten-minute window. The counter uses atomic, conditional writes. Deploy behind Vercel's trusted IP header or, on other hosting, expect the socket IP to be the rate-limit key. Do not trust a client-supplied forwarding header.

Generate a unique, high-entropy password per locked gallery. Read it without echo and compute the digest locally:

```bash
read -rsp 'Gallery password: ' photoPassword; printf '\n'
printf '%s' "$photoPassword" | node -e 'const c = require("node:crypto"); const s = c.randomBytes(16); const p = require("node:fs").readFileSync(0); if (!p.length || p.length > 256) process.exit(1); console.log(`${s.toString("hex")}.${c.scryptSync(p, s, 32).toString("hex")}`)'
unset photoPassword
```

Store the digest in the deployment secret manager under the slug. Share only the password, separately from the link. Never commit the digest, password, or service tokens. Four-hour cookies are scoped to a gallery and stop working after a publish, slug change, or password rotation. Configure the new slug's digest before publishing a slug change. Remove obsolete digests and disable older deployments that still have credentials when rotating passwords or changing access.

## Import and publish

Create a folder outside the checkout with the image files and `gallery.json`. Keep `id` stable across imports. Supply alt text for every image, in the intended order:

```json
{
  "id": "mountain-light",
  "title": "Mountain light",
  "slug": "mountain-light",
  "access": "locked",
  "photos": [{ "file": "ridge.jpg", "alt": "Early light on a rocky ridge" }]
}
```

Run `npm run photos:import -- /absolute/path/to/gallery-folder` with the importer variables. The importer strips image metadata, writes WebP width variants without upscaling, and keeps an uncropped detail up to 4096 px on its longer edge. It caps each response at 4 MB. Originals stay in your folder. If an import fails, already uploaded objects stay private and can be reused on a rerun.

A locked page shows the album title and a coarse 4×4 grid of quantized colors for each photo, with the tile's aspect ratio and an opaque layout key. Photo alt text and image variants require the password. Older records show neutral tiles until you rerun the import with the original files and publish the updated draft in Studio. Deploy the updated site before publishing new imports.

The importer writes only a draft under `drafts.gallery.<id>`. Reimporting the same files keeps Studio edits. New filenames append photos. Updated files replace their corresponding image bytes in the draft without changing the order or alt text. To remove a photo, delete it from the album’s photo list in Studio and publish. Also remove it from the local manifest so a later import does not add it back. Keep referenced R2 objects when removing or replacing photos; clean up unreferenced objects separately after checking both published documents and drafts.

In Studio, review the draft, edit the metadata or order, and publish. Configure a password digest before publishing a locked gallery. Check an anonymous query and a direct lookup for the dotted ID in a **disposable Sanity dataset** before rollout. Neither should return the gallery. Likewise confirm an unsigned R2 URL cannot return a file. Studio prevents creating or duplicating galleries with root-level IDs; privileged API writers must not create root-level `photoGallery` documents.

From a private window, verify the landing page, locked prompt, direct variant URLs, and page-data response. After unlocking, open the full-size photo. Every image request rechecks the published Sanity access state. Photos use `no-store`, including public galleries, so switching to locked does not leave public CDN entries. This cannot remove photos already saved by a visitor.

## Disposable Boat verification

Create an absolute fixture path outside the checkout that does not yet exist. The fixture runner uses local WebP images, a local Sanity adapter, and an R2 adapter that enforces conditional writes. The app still executes its normal server access checks, password verification, cookies, and image delivery. It does not use real service credentials.

```bash
fixtureDir="$BB_THREAD_STORAGE/photos-fixture"
node scripts/photos-fixture.mjs prepare "$fixtureDir"
node scripts/photos-fixture.mjs build "$fixtureDir"
bb-sandbox-preview start --port 3000 --name photos --cwd "$PWD" -- \
  node scripts/photos-fixture.mjs start "$fixtureDir"
```

Use the preview URL in `bb-browser`. Open `/photos/mountain-light` for mixed orientations, `/photos/long-horizons` for all-wide images, and `/photos/locked-ridge` for the password flow. The disposable password is `fixture-password`. To test the route responses:

```bash
PHOTOS_TEST_ORIGIN='<HTTPS preview origin>' PHOTOS_TEST_FIXTURE_DIR="$fixtureDir" npm run photos:test
```

Use a fresh fixture directory for a clean rate-limit run. Verify real Sanity permissions, private R2 and Vercel delivery separately before launch. The fixture does not validate cloud policy.
