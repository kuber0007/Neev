import crypto from 'node:crypto'
import { parseCookie as parse } from 'cookie'
import { db } from './db.js'
import { CONFIG } from './config.js'
const key = CONFIG.production ? '__Host-neev' : 'neev'
const options = { httpOnly: true, secure: CONFIG.production, sameSite: 'lax', path: '/' }
const ttl = 12 * 3600000
const digest = (value) => crypto.createHash('sha256').update(value).digest('hex')
const current = (req) => digest(parse(req.headers.cookie || '')[key] || '')

export function logout(req, res) {
  db.prepare('DELETE FROM sessions WHERE digest=? OR expires<=?').run(current(req), Date.now())
  res.clearCookie(key, options)
}
export function issue(req, res, id) {
  logout(req, res)
  const value = crypto.randomBytes(32).toString('base64url')
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(value), id, Date.now() + ttl)
  res.cookie(key, value, { ...options, maxAge: ttl })
}
export function session(req) {
  return db
    .prepare(
      `SELECT u.id AS sub,u.role,u.agency_id AS agencyId FROM sessions s
    JOIN users u ON u.id=s.user_id LEFT JOIN agencies a ON a.id=u.agency_id
    WHERE s.digest=? AND s.expires>? AND (u.role='admin' OR a.status='active')`,
    )
    .get(current(req), Date.now())
}
export function requireAuth(req, res, next) {
  req.user = session(req)
  if (!req.user || (req.get('X-Neev-User') && req.get('X-Neev-User') !== req.user.sub))
    return res.status(401).json({ error: 'Please sign in again.' })
  next()
}
export function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' })
    next()
  })
}
