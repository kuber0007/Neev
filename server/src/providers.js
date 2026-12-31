import fs from 'node:fs/promises'
import path from 'node:path'
import { v2 as cloud } from 'cloudinary'
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { db } from './db.js'
import { CONFIG, SERVER_ROOT } from './config.js'
import { createHash, randomUUID } from 'node:crypto'
import { transcodeCloudinary } from './cloud-video.js'
import { fileTypeFromFile } from 'file-type'
export const hash = (b) => createHash('sha256').update(b).digest('hex')
db.exec('CREATE TABLE IF NOT EXISTS storage_identity(id TEXT PRIMARY KEY,destination TEXT UNIQUE)')
const profiles = new Map()
export function accounts() {
  const result = new Map()
  for (const [id, driver] of profiles) result.set(id, driver)
  return result
}
export async function reload() {
  const file = process.env.STORAGE_FILE
  const list = file ? JSON.parse(await fs.readFile(path.resolve(SERVER_ROOT, file), 'utf8')) : {}
  if (process.env.NEEV_CLOUDINARY_NAME || process.env.NEEV_CLOUDINARY_KEY || process.env.NEEV_CLOUDINARY_SECRET) {
    if (list.cloudA) throw Error('Duplicate cloudA profile')
    list.cloudA = { type: 'cloudinary', cloudName: process.env.NEEV_CLOUDINARY_NAME, apiKey: process.env.NEEV_CLOUDINARY_KEY, apiSecret: process.env.NEEV_CLOUDINARY_SECRET }
  }
  const next = new Map()
  for (const [id, p] of Object.entries(list)) {
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(id) || id === 'local') throw Error('Invalid profile')
    const key = (name) => 'neev/' + name
    let driver
    if (p.type === 'folder') {
      const dir = path.resolve(SERVER_ROOT, p.directory)
      if (
        dir === CONFIG.uploadDir ||
        dir.includes(path.sep + 'dist' + path.sep) ||
        dir.endsWith(path.sep + 'dist')
      )
        throw Error('Invalid directory')
      driver = {
        put: async (n, b) => {
          await fs.mkdir(dir, { recursive: true })
          await fs.writeFile(path.join(dir, n), b)
        },
        get: (n) => fs.readFile(path.join(dir, n)),
        del: (n) => fs.rm(path.join(dir, n), { force: true }),
      }
    } else if (p.type === 'cloudinary') {
      const options = {
        cloud_name: p.cloudName,
        api_key: p.apiKey,
        api_secret: p.apiSecret,
        resource_type: 'raw',
        type: 'authenticated',
        timeout: 45000,
        secure: true,
      }
      if (!p.cloudName || !p.apiKey || !p.apiSecret) throw Error('Missing cloud credentials')
      driver = {
        transcode: (input, destination, signal) => transcodeCloudinary({ cloud, options, input, destination, signal,
          checkFile: async (file) => (await fileTypeFromFile(file))?.ext === 'mp4' }),
        put: (n, b) =>
          new Promise((resolve, reject) =>
            cloud.uploader
              .upload_stream({ ...options, public_id: key(n), overwrite: true }, (err, r) =>
                err ? reject(err) : resolve(r),
              )
              .end(b),
          ),
        get: async (n) => {
          const url = cloud.url(key(n), { ...options, sign_url: true })
          const r = await fetch(url, { signal: AbortSignal.timeout(45000), redirect: 'error' })
          if (!r.ok) throw Error('Cloud read failed')
          return Buffer.from(await r.arrayBuffer())
        },
        del: (n) => cloud.uploader.destroy(key(n), { ...options, invalidate: true }),
      }
    } else if (['s3', 'r2'].includes(p.type)) {
      if (
        !p.accessKeyId ||
        !p.secretAccessKey ||
        !p.bucket ||
        (p.type === 'r2' && !/^[a-f0-9]{32}$/.test(p.accountId))
      )
        throw Error('Missing bucket credentials')
      const s = new S3Client({
        region: p.region || (p.type === 'r2' ? 'auto' : 'ap-south-1'),
        endpoint: p.type === 'r2' ? 'https://' + p.accountId + '.r2.cloudflarestorage.com' : undefined,
        credentials: { accessKeyId: p.accessKeyId, secretAccessKey: p.secretAccessKey },
        maxAttempts: 2,
        requestChecksumCalculation: 'WHEN_REQUIRED',
      })
      const send = (C, n, b) =>
        s.send(new C({ Bucket: p.bucket, Key: key(n), Body: b }), { abortSignal: AbortSignal.timeout(45000) })
      driver = {
        put: (n, b) => send(PutObjectCommand, n, b),
        get: async (n) => Buffer.from(await (await send(GetObjectCommand, n)).Body.transformToByteArray()),
        del: (n) => send(DeleteObjectCommand, n),
      }
    } else throw Error('Invalid storage type')
    const identity = hash(
      JSON.stringify([
        p.type,
        p.type === 'folder'
          ? path.resolve(SERVER_ROOT, p.directory)
          : p.type === 'cloudinary'
            ? p.cloudName
            : [p.accountId, p.bucket],
      ]),
    )
    const previous = db
      .prepare('SELECT id,destination FROM storage_identity WHERE id=? OR destination=?')
      .all(id, identity)
    if (previous.some((r) => r.id !== id || r.destination !== identity))
      throw Error('Use a distinct profile and destination')
    if ([...next.values()].some((x) => x.identity === identity)) throw Error('Duplicate storage destination')
    next.set(id, { ...driver, type: p.type, identity })
  }
  for (const [id, d] of next)
    db.prepare('INSERT OR IGNORE INTO storage_identity VALUES(?,?)').run(id, d.identity)
  profiles.clear()
  for (const pair of next) profiles.set(...pair)
}
export async function testAccount(id) {
  const p = profiles.get(id)
  if (!p) throw Error('Unknown profile')
  const n = 'test-' + randomUUID() + '.bin',
    b = Buffer.from(randomUUID())
  try {
    await p.put(n, b)
    if (!(await p.get(n)).equals(b)) throw Error('Read mismatch')
  } finally {
    await p.del(n)
  }
}
try {
  await reload()
} catch {
  console.error('Storage profiles unavailable. Check STORAGE_FILE.')
}
