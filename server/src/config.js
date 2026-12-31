import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

export const SERVER_ROOT = fileURLToPath(new URL('../', import.meta.url))
dotenv.config({ path: path.join(SERVER_ROOT, '.env'), quiet: true })
const production = process.env.NODE_ENV === 'production'
const port = Number(process.env.PORT || 4100)
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  (production
    ? ''
    : [port, 5180]
        .flatMap((n) => ['localhost', '127.0.0.1'].map((host) => 'http://' + host + ':' + n))
        .join(','))
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
if (
  production &&
  (!allowedOrigins.length || allowedOrigins.some((o) => !o.startsWith('https://') || new URL(o).origin !== o))
)
  throw Error('Set ALLOWED_ORIGINS to exact HTTPS origins')
export const CONFIG = {
  production,
  port,
  allowedOrigins,
  demo: !production && process.env.DEMO_MODE === 'true',
  dbPath: path.resolve(SERVER_ROOT, process.env.DB_PATH || './data/neev.sqlite'),
  uploadDir: path.resolve(SERVER_ROOT, process.env.UPLOAD_DIR || './uploads'),
}
