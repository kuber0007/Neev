import { parseCookie } from 'cookie'
import { CONFIG } from './config.js'
import { session } from './session.js'
import { db } from './db.js'
import { officeTime } from '../../src/lib/time.js'

// The cookie is scoped to media requests. Each link has its own grant so opening
// two shortlists in separate tabs does not invalidate the first one.
export function allowMedia(res, client) {
  res.cookie('gallery-' + client.id, client.shareToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: CONFIG.production,
    path: '/uploads',
    maxAge: 12 * 3600000,
  })
}
export function mediaAccess(req, res, next) {
  res.set('Cache-Control', 'private, no-store')
  if (!/^\/[a-f0-9-]{36}\.(jpg|webp|png|avif|mp4|webm)$/.test(req.path)) return res.sendStatus(404)
  const url = '/uploads' + req.path
  const asset = db.prepare('SELECT agency_id FROM media WHERE url=?').get(url)
  if (!asset) return res.sendStatus(404)
  if (session(req)?.agencyId === asset.agency_id) return next()
  const check = db.prepare(`SELECT 1 FROM clients c JOIN agencies a ON c.agency_id=a.id
   JOIN json_each(c.property_ids_json) ids JOIN properties p ON p.id=ids.value AND p.agency_id=a.id
   WHERE c.share_token=? AND a.id=? AND a.status='active'
   AND (c.link_expires_at IS NULL OR c.link_expires_at>=?)
   AND (p.video_url=? OR EXISTS(SELECT 1 FROM json_each(p.photos_json) WHERE value=?)) LIMIT 1`)
  for (const [name, value] of Object.entries(parseCookie(req.headers.cookie || ''))) {
    if (name.startsWith('gallery-') && check.get(value, asset.agency_id, officeTime().slice(0, 10), url, url))
      return next()
  }
  res.sendStatus(404)
}
