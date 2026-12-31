import { createWriteStream } from 'node:fs'
import { stat, rm, rename } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { Readable, Transform } from 'node:stream'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

const MAX_BYTES = 50 * 1024 * 1024
const transform = { crop: 'limit', width: 1280, height: 1280, video_codec: 'h264',
  audio_codec: 'aac', fps: 30, bit_rate: '1800k', flags: 'no_stream', format: 'mp4' }
const publicError = (message, status = 503) => Object.assign(Error(message), { publicStatus: status })
export async function freeBudget(cloud, options) {
  const usage = await cloud.api.usage({ cloud_name: options.cloud_name,
    api_key: options.api_key, api_secret: options.api_secret, timeout: 30000 })
  const used = Number(usage.credits?.usage)
  const limit = Number(usage.credits?.limit)
  // Reserve four credits for the input, one HD transformation, and download.
  if (!Number.isFinite(used) || !Number.isFinite(limit) || Math.min(25, limit) - used < 4)
    throw publicError('Video processing is paused to preserve the free Cloudinary allowance. Try again after the allowance renews.')
}

export async function transcodeCloudinary({ cloud, options, input, destination, signal, fetcher = fetch, checkFile }) {
  const tempId = 'neev/transcode/' + randomUUID()
  const tmp = destination + '.part'
  const opts = { ...options, resource_type: 'video', type: 'authenticated', secure: true, timeout: 180000 }
  let uploadAttempted = false
  try {
    await freeBudget(cloud, opts)
    uploadAttempted = true
    const inputInfo = await cloud.uploader.upload(input, { ...opts, public_id: tempId,
      overwrite: false, unique_filename: false })
    const { duration, width, height } = inputInfo
    if (inputInfo.public_id !== tempId || !Number.isFinite(duration) || duration <= 0 || duration > 180 ||
      !Number.isFinite(width) || !Number.isFinite(height) || width * height <= 0 || width * height > 9000000 || Math.max(width, height) > 4096)
      throw publicError('Choose a readable video up to 3 minutes and 4K.', 400)
    await cloud.uploader.explicit(tempId, { ...opts, eager: [transform], eager_async: true })
    const { format, ...transformation } = transform
    const url = cloud.url(tempId, { ...opts, format, transformation: [transformation],
      version: inputInfo.version, sign_url: true })
    // Keep delivery private and use the same signed eager URL for each bounded retry.
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com')
      throw publicError('Unexpected video processing host.')
    const deadline = Date.now() + 240000
    let response
    while (Date.now() < deadline) {
      response = await fetcher(url, { redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]) })
      if (response.ok) break
      const pending = response.status === 423 || response.status === 420
      await response.body?.cancel()
      if (!pending) throw publicError('Cloudinary could not convert this video. Try another clip.')
      response = undefined
      await delay(3000, undefined, { signal })
    }
    if (!response?.ok) throw publicError('Video processing timed out. Try a shorter clip.', 408)
    if (Number(response.headers.get('content-length')) > MAX_BYTES) {
      await response.body?.cancel()
      throw publicError('The compressed tour exceeds 50 MiB. Choose a shorter clip.', 413)
    }
    let received = 0
    const cap = new Transform({
      transform(chunk, _encoding, cb) { received += chunk.length; cb(received > MAX_BYTES ?
        publicError('The compressed tour exceeds 50 MiB.', 413) : null,
        received <= MAX_BYTES ? chunk : undefined) }
    })
    await pipeline(Readable.fromWeb(response.body), cap, createWriteStream(tmp, { flags: 'wx', mode: 0o600 }), { signal })
    if ((await stat(tmp)).size < 16 || !(await checkFile(tmp))) throw publicError('Cloudinary returned an invalid video.')
    await rename(tmp, destination)
  } catch (err) {
    if (err.publicStatus) throw err
    console.error('[video-cloud]', err.code || err.name || 'failed')
    throw publicError('Cloud video processing is unavailable. The original listing was not changed.')
  } finally {
    await rm(tmp, { force: true }).catch(() => {})
    // This ID is created for this conversion only. Never delete saved media.
    if (uploadAttempted)
      await cloud.uploader.destroy(tempId, { ...opts, invalidate: true, timeout: 30000 })
        .catch(() => console.error('[video-cloud] temporary asset cleanup failed'))
  }
}
