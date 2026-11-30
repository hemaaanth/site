import { AwsClient } from 'aws4fetch'

export function createPhotoStorage(env = process.env) {
  const account = env.PHOTOS_R2_ACCOUNT_ID
  const bucket = env.PHOTOS_R2_BUCKET
  const accessKeyId = env.PHOTOS_R2_ACCESS_KEY_ID
  const secretAccessKey = env.PHOTOS_R2_SECRET_ACCESS_KEY
  if (!/^[a-f0-9]{32}$/.test(account ?? '') ||
      !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket ?? '') ||
      !accessKeyId || !secretAccessKey) return null

  const signer = new AwsClient({ accessKeyId, secretAccessKey, region: 'auto', service: 's3', retries: 0 })
  return (key, options = {}) => signer.fetch(
    `https://${account}.r2.cloudflarestorage.com/${bucket}/${key}`,
    { ...options, redirect: 'error', signal: AbortSignal.timeout(12_000) },
  )
}
