import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import express from 'express'
import { CONFIG } from './config.js'
import { db } from './db.js'

export function check(value, message = 'Invalid input', status = 400) {
  if (!value) throw Object.assign(new Error(message), { publicStatus: status })
}
const limit = (max, windowMs = 60000) =>
  rateLimit({
    limit: max,
    windowMs,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests. Try again later.' },
  })
export function protect(app) {
  if (process.env.TRUST_PROXY === 'loopback') app.set('trust proxy', 'loopback')
  app.use(
    helmet({
      strictTransportSecurity: CONFIG.production ? undefined : false,
      contentSecurityPolicy: {
        directives: {
          'default-src': ["'self'"],
          'img-src': ["'self'", 'data:', 'blob:'],
          'media-src': ["'self'", 'blob:'],
          'font-src': ["'self'", 'data:'],
          'frame-ancestors': ["'none'"],
          'upgrade-insecure-requests': CONFIG.production ? [] : null,
        },
      },
    }),
  )
  app.use(
    '/api',
    (req, res, next) => {
      res.set('Cache-Control', 'no-store')
      const origin = req.get('origin')
      check(!origin || CONFIG.allowedOrigins.includes(origin), 'Origin not allowed', 403)
      if (!['GET', 'HEAD'].includes(req.method))
        check(req.get('X-Neev') === '1' && (origin || !CONFIG.production), 'Invalid request origin', 403)
      next()
    },
    limit(300),
  )
  app.use(['/api/auth/login', '/api/admin/credentials'], limit(15, 900000))
  app.use('/api/upload', limit(30))
  app.use('/uploads', limit(1200))
  app.use('/api/admin/storage', limit(45))
  app.use('/api/public/share', limit(90))
  app.use(express.json({ limit: '64kb' }))
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH'].includes(req.method) && req.path !== '/upload') {
      const body = req.body
      check(body && typeof body === 'object' && !Array.isArray(body))
      for (const [key, value] of Object.entries(body)) {
        if (['amenities', 'propertyIds', 'photos'].includes(key)) {
          check(
            Array.isArray(value) &&
              value.length <= 100 &&
              value.every((s) => typeof s === 'string' && s.length <= 512),
          )
        } else if (key === 'modules') {
          check(
            value &&
              typeof value === 'object' &&
              !Array.isArray(value) &&
              Object.entries(value).every(
                ([k, v]) => ['calendar', 'whatsapp'].includes(k) && typeof v === 'boolean',
              ),
          )
        } else if (['lengthFt', 'breadthFt'].includes(key)) {
          check(
            typeof value === 'number' &&
              Number.isFinite(value) &&
              value > 0 &&
              Number.isSafeInteger(Math.round(value * 100)) &&
              Math.round(value * 100) / 100 === value,
            'Enter positive dimensions with up to two decimal places.',
          )
        } else if (['price', 'sqft', 'totalFloors', 'mrr'].includes(key)) {
          check(Number.isSafeInteger(value) && value >= 0, 'Invalid amount or size')
        } else if (key === 'linkExpiresAt' && !value) continue
        else {
          check(typeof value === 'string' && value.length <= 4000 && !value.includes('\0'), 'Invalid field')
          if (!/password/i.test(key)) body[key] = value.trim()
        }
      }
      if (body.linkExpiresAt) {
        const day = new Date(body.linkExpiresAt)
        check(
          Number.isFinite(+day) && day.toISOString().slice(0, 10) === body.linkExpiresAt,
          'Invalid expiration date',
        )
      }
      if (body.accent !== undefined) check(/^#[a-f0-9]{6}$/i.test(body.accent), 'Invalid colour')
      if (body.plan) check(['Standard', 'Growth', 'Pro', 'Starter'].includes(body.plan))
      if (body.ownerEmail) check(/^\S+@\S+\.\S+$/.test(body.ownerEmail), 'Invalid email')
    }
    next()
  })
}
export function validateProperty(p, agency, legacy = false) {
  check(
    (p.lengthFt > 0 && p.breadthFt > 0) || (legacy && p.lengthFt == null && p.breadthFt == null),
    'Enter both length and breadth in feet.',
  )
  check(
    p.title && p.locality && p.price > 0 && p.sqft > 0,
    'Enter a title, locality, positive price and area.',
  )
  check(!p.status || ['Available', 'Sold', 'Hold'].includes(p.status), 'Invalid listing status')
  check(p.photos?.length && p.photos.length <= 10, 'Choose 1–10 photos.')
  check(!p.photos.includes(p.videoUrl), 'A tour cannot be a photo.')
  for (const url of [...p.photos, ...(p.videoUrl ? [p.videoUrl] : [])]) {
    if (CONFIG.demo && url !== p.videoUrl && /^\/example-[0-7]\.webp$/.test(url)) continue
    check(
      db.prepare('SELECT 1 FROM media WHERE url=? AND agency_id=?').get(url, agency) &&
        (url === p.videoUrl ? /\.(mp4|webm)$/ : /\.(jpg|png|webp|avif)$/).test(url),
      'Choose media uploaded by this office.',
    )
  }
}
export function validateSelection(ids, agency) {
  check(new Set(ids).size === ids.length, 'Choose distinct properties.')
  const find = db.prepare('SELECT 1 FROM properties WHERE id=? AND agency_id=?')
  check(
    ids.every((id) => find.get(id, agency)),
    'Select properties from your office.',
  )
}
