// Optional local media reader. The API remains the only writer and recovery worker.
import express from 'express'
import { protect } from './guards.js'
import { mediaAccess } from './media.js'
import { CONFIG } from './config.js'
import { db } from './db.js'
db.exec('PRAGMA query_only=ON')
const app = express()
protect(app)
app.use(
  '/uploads',
  mediaAccess,
  (req, res, next) => {
    res.set('Cache-Control', 'private, no-cache, must-revalidate')
    next()
  },
  express.static(CONFIG.uploadDir, { cacheControl: false }),
  (_req, res) => res.sendStatus(503),
)
app.listen(Number(process.env.READER_PORT || 4101), '127.0.0.1', () => console.log('Media reader ready'))
