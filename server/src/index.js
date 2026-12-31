import { storage, tick, recover, register, purgeLocal } from './storage.js'
import { queue, status, startJobs, once as idempotent } from './jobs.js'
import { hash } from './providers.js'
import { mediaAccess, allowMedia } from './media.js'
import { officeTime } from '../../src/lib/time.js'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import express from 'express'
import { fileTypeFromFile } from 'file-type'
import { optimizeVideo } from './video.js'
import sharp from 'sharp'
import { requireAdmin, requireAuth, issue, logout, session } from './session.js'
import { protect, check, validateSelection, validateProperty } from './guards.js'
import multer from 'multer'
import { CONFIG, SERVER_ROOT } from './config.js'
import { db, mapAgency, mapClient, mapProperty, mapVisit, mapWaLog, atomic } from './db.js'
import { hashPassword, normalizePhone, requireValidPhone, verifyPassword } from './security.js'
import { addSseClient, broadcastEvent } from './events.js'

const app = express()
protect(app)
storage(app)
const temp = path.join(CONFIG.uploadDir, '.incoming')
fs.mkdirSync(temp, { recursive: true })
// Multipart files left by a terminated process are never complete uploads.
for (const entry of fs.readdirSync(temp)) fs.rmSync(path.join(temp, entry), { recursive: true, force: true })
app.use(
  '/uploads',
  mediaAccess,
  recover,
  express.static(CONFIG.uploadDir, { cacheControl: false }),
  (_req, res) => res.sendStatus(404),
)
const upload = multer({ dest: temp, limits: { files: 1, fields: 0, parts: 2, fileSize: 50 * 1024 * 1024 } })

function validateSlot(agency, slot, client, property) {
  const time = Date.parse(slot.replace(' ', 'T') + '+05:30')
  check(
    Number.isFinite(time) && officeTime(time) === slot && time > Date.now(),
    'Choose a future time in IST.',
  )
  const conflict = db
    .prepare(
      "SELECT id FROM visits WHERE agency_id=? AND slot=? AND status='confirmed' AND NOT(client_id=? AND property_id=?)",
    )
    .get(agency, slot, client, property)
  check(!conflict, 'That time is booked. Choose another slot.', 409)
}
function requireModule(agency, name) {
  check(
    mapAgency(db.prepare('SELECT * FROM agencies WHERE id=?').get(agency))?.modules[name],
    'Module unavailable',
    403,
  )
}
function removeUnusedMedia(agencyId, urls) {
  const used = db.prepare(`SELECT 1 FROM properties p WHERE p.agency_id=?
    AND (p.video_url=? OR EXISTS(SELECT 1 FROM json_each(
      CASE WHEN json_valid(p.photos_json) THEN p.photos_json ELSE '[]' END) WHERE value=?)) LIMIT 1`)
  const remove = db.prepare('DELETE FROM media WHERE url=? AND agency_id=?')
  for (const url of new Set(
    urls.filter((item) => typeof item === 'string' && item.startsWith('/uploads/')),
  )) {
    if (used.get(agencyId, url, url)) continue
    const deleted = remove.run(url, agencyId)
    if (deleted.changes) fs.rmSync(path.join(CONFIG.uploadDir, path.basename(url)), { force: true })
  }
}
function cleanupAbandonedUploads() {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000
  const abandoned = db
    .prepare(
      `WITH referenced(agency_id,url) AS MATERIALIZED (
       SELECT agency_id,video_url FROM properties WHERE video_url!=''
       UNION SELECT p.agency_id,j.value FROM properties p,json_each(p.photos_json) j
      )
      SELECT m.url,m.agency_id FROM media m LEFT JOIN referenced r ON r.agency_id=m.agency_id AND r.url=m.url
      WHERE m.created_at>0 AND m.created_at<? AND r.url IS NULL LIMIT 500`,
    )
    .all(cutoff)
  const remove = db.prepare('DELETE FROM media WHERE url=? AND agency_id=?')
  for (const item of abandoned) {
    if (remove.run(item.url, item.agency_id).changes)
      fs.rmSync(path.join(CONFIG.uploadDir, path.basename(item.url)), { force: true })
  }
}
// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'neev-api', timestamp: new Date().toISOString() })
})

// Real-time Server-Sent Events stream (scoped by agencyId for tenants, * for admin)
app.get('/api/events', requireAuth, addSseClient)

// Tenant-scoped bootstrap for logged-in client office (or all data for super admin)
let cached
app.get(
  '/api/bootstrap',
  requireAuth,
  (req, res, next) => {
    const revision = () => db.prepare('SELECT total_changes() AS n').get().n
    if (cached?.actor === req.user.sub && cached.n === revision() && cached.until > Date.now())
      return res.type('json').send(cached.data)
    const send = res.json.bind(res)
    res.json = (value) => {
      if (res.statusCode !== 200) return send(value)
      const data = JSON.stringify(value)
      if (data.length < 4000000)
        cached = { actor: req.user.sub, n: revision(), until: Date.now() + 3000, data }
      return res.type('json').send(data)
    }
    next()
  },
  (req, res) => {
    if (req.user.role === 'admin') {
      const agencies = db
        .prepare(
          `SELECT a.*,u.email,
      (SELECT count(*) FROM properties WHERE agency_id=a.id) AS properties,
      (SELECT count(*) FROM clients WHERE agency_id=a.id) AS clients
      FROM agencies a LEFT JOIN users u ON a.id=u.agency_id AND u.role='owner'
      ORDER BY a.created_at DESC`,
        )
        .all()
        .map((row) => ({
          ...mapAgency(row),
          ownerEmail: row.email,
          propertyCount: row.properties,
          clientCount: row.clients,
        }))
      return res.json({ agencies })
    }

    const agencyId = req.user.agencyId
    const agencyRow = db.prepare('SELECT * FROM agencies WHERE id = ?').get(agencyId)
    if (!agencyRow) return res.status(404).json({ error: 'Office not found' })
    if (agencyRow.status !== 'active') {
      return res
        .status(403)
        .json({ error: 'Your office account is currently paused. Contact your provider.' })
    }

    const agencies = [mapAgency(agencyRow)]
    const properties = db
      .prepare('SELECT * FROM properties WHERE agency_id = ? ORDER BY created_at DESC')
      .all(agencyId)
      .map(mapProperty)
    const clients = db
      .prepare('SELECT * FROM clients WHERE agency_id = ? ORDER BY created_at DESC')
      .all(agencyId)
      .map(mapClient)
    const visits = db
      .prepare('SELECT * FROM visits WHERE agency_id = ? ORDER BY created_at DESC')
      .all(agencyId)
      .map(mapVisit)
    const whatsappLogs = db
      .prepare('SELECT * FROM whatsapp_logs WHERE agency_id = ? ORDER BY created_at DESC')
      .all(agencyId)
      .map(mapWaLog)
    res.json({ agencies, properties, clients, visits, whatsappLogs })
  },
)

// ==================== AUTHENTICATION (LOGIN ONLY — NO PUBLIC SIGNUP!) ====================
app.post('/api/auth/login', async (req, res) => {
  const { email, password, portal } = req.body || {}
  check(['client', 'admin'].includes(portal), 'Select a valid portal')
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' })

  const user = db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(String(email).trim())
  const valid = await verifyPassword(password, user?.password_hash)
  if (
    !valid ||
    !user ||
    !db.prepare('SELECT 1 FROM users WHERE id=? AND password_hash=? AND email=?').get(user.id, user.password_hash, user.email)
  ) {
    return res.status(401).json({ error: 'Invalid email or password' })
  }

  // Enforce strict portal separation
  if (portal === 'admin' && user.role !== 'admin') {
    return res.status(403).json({ error: 'This login page is for Super Admin only.' })
  }
  if (portal === 'client' && user.role !== 'owner') {
    return res.status(403).json({ error: 'Please sign in at the Super Admin portal (admin.domain.com).' })
  }

  if (user.role === 'owner') {
    const agency = db.prepare('SELECT status FROM agencies WHERE id = ?').get(user.agency_id)
    if (!agency || agency.status !== 'active') {
      return res.status(403).json({ error: 'Your office account is paused. Please contact your provider.' })
    }
  }

  issue(req, res, user.id)
  res.json({
    user: { id: user.id, name: user.name, email: user.email, role: user.role, agencyId: user.agency_id },
  })
})

// Public self-registration is explicitly DISABLED — offices are created ONLY by Super Admin!
app.post('/api/auth/register', (_req, res) => {
  res.status(403).json({
    error: 'Self-registration is disabled. Client offices are created exclusively by the Super Admin.',
  })
})

app.get('/api/auth/me', (req, res) => {
  req.user = session(req)
  if (!req.user) return res.json({ user: null })
  const user = db.prepare('SELECT id, name, email, role, agency_id FROM users WHERE id = ?').get(req.user.sub)
  if (!user) return res.status(401).json({ error: 'User not found' })
  res.json({
    user: { id: user.id, name: user.name, email: user.email, role: user.role, agencyId: user.agency_id },
  })
})

// ==================== FILE UPLOADS (Authenticated Only) ====================
app.post('/api/auth/logout', (req, res) => {
  logout(req, res)
  res.json({ ok: true })
})

let incoming = 0
app.post(
  '/api/upload',
  requireAuth,
  (req, res, next) => {
    check(req.user.agencyId, 'Office login required', 403)
    check(incoming < 6, 'Upload capacity reached. Retry shortly.', 503)
    const disk = fs.statfsSync(CONFIG.uploadDir)
    check(disk.bavail * disk.bsize > 512 * 1048576, 'Storage is nearly full.', 507)
    incoming++
    res.once('close', () => incoming--)
    next()
  },
  upload.single('file'),
  queue,
)
app.get('/api/jobs/:id', requireAuth, status)
startJobs(async (file, agency) => {
  try {
    const type = await fileTypeFromFile(file.path).catch(() => null)
    const image = type && ['jpg', 'png', 'webp', 'avif'].includes(type.ext)
    const video = type && ['mp4', 'webm', 'mov'].includes(type.ext)
    check(
      type && (image || video) && type.mime === file.mimetype,
      'Choose a JPEG, PNG, WebP, AVIF, MP4, MOV or WebM file.',
    )

    const filename = crypto.randomUUID() + (image ? '.webp' : '.mp4')
    const url = '/uploads/' + filename
    const destination = path.join(CONFIG.uploadDir, filename)
    try {
      if (image) {
        try {
          await sharp(file.path, { failOn: 'error', limitInputPixels: 40000000 })
            .rotate()
            .resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 80, effort: 4 })
            .toFile(destination)
        } catch {
          throw Object.assign(new Error('This image is invalid or exceeds the supported image dimensions.'), {
            publicStatus: 400,
          })
        }
      } else {
        const controller = new AbortController()

        await optimizeVideo(file.path, destination, controller.signal)
      }
      const size = fs.statSync(destination).size
      const digest = hash(await fs.promises.readFile(destination))
      const stored = register(url, agency, size, digest)
      if (stored !== url) fs.rmSync(destination, { force: true })
      return {
        url: stored,
        name: image ? filename : 'Property tour.mp4',
        mimeType: image ? 'image/webp' : 'video/mp4',
        size,
        originalSize: file.size,
      }
    } catch (error) {
      fs.rmSync(destination, { force: true })
      throw error
    }
  } finally {
    fs.rmSync(file.path, { force: true })
  }
})

function buyerClient(client) {
  const { agencyId, name, shareToken, propertyIds, responses, linkExpiresAt } = client
  return {
    agencyId,
    name,
    shareToken,
    propertyIds,
    linkExpiresAt,
    responses: Object.fromEntries(propertyIds.filter((id) => responses[id]).map((id) => [id, responses[id]])),
  }
}

// ==================== PUBLIC BUYER SHARE LINK (Zero Buyer Login) ====================
function isLinkExpired(expiresAt) {
  if (!expiresAt) return false
  const today = officeTime().slice(0, 10)
  return today > String(expiresAt).slice(0, 10)
}

app.get('/api/public/share/:token', (req, res) => {
  const clientRow = db
    .prepare(
      "SELECT * FROM clients WHERE share_token = ? AND agency_id IN (SELECT id FROM agencies WHERE status = 'active')",
    )
    .get(req.params.token)
  if (!clientRow) return res.status(404).json({ error: 'Share link not found' })
  if (isLinkExpired(clientRow.link_expires_at)) {
    return res.status(410).json({
      error: `This property link ended on ${clientRow.link_expires_at}.`,
      expired: true,
      expiresAt: clientRow.link_expires_at,
    })
  }

  const preview = session(req)?.agencyId === clientRow.agency_id
  if (!clientRow.opened_at && !preview) {
    const now = officeTime()
    db.prepare('UPDATE clients SET opened_at = ? WHERE id = ?').run(now, clientRow.id)
    clientRow.opened_at = now
    broadcastEvent('OPENED', clientRow.agency_id, {})
  }

  const agency = mapAgency(db.prepare('SELECT * FROM agencies WHERE id = ?').get(clientRow.agency_id))
  const client = mapClient(clientRow)
  const props = db
    .prepare(
      `SELECT p.* FROM json_each(?) ids JOIN properties p ON p.id=ids.value
    WHERE p.agency_id=? ORDER BY ids.key`,
    )
    .all(clientRow.property_ids_json, clientRow.agency_id)
    .map(mapProperty)
  const { id, name, initials, city, accent, phone, whatsapp, modules } = agency
  allowMedia(res, client)
  res.json({
    agency: { id, name, initials, city, accent, phone, whatsapp, modules },
    client: buyerClient(client),
    properties: props,
  })
})

app.post('/api/public/share/:token/respond', idempotent, (req, res) => {
  const { propertyId, status, reason = '', note = '', visitSlot = '' } = req.body || {}
  const clientRow = db
    .prepare(
      "SELECT * FROM clients WHERE share_token = ? AND agency_id IN (SELECT id FROM agencies WHERE status = 'active')",
    )
    .get(req.params.token)
  if (!clientRow) return res.status(404).json({ error: 'Share link not found' })
  if (isLinkExpired(clientRow.link_expires_at)) {
    return res.status(410).json({ error: 'This property link has expired.' })
  }
  check(
    status &&
      typeof propertyId === 'string' &&
      visitSlot.length <= 32 &&
      reason.length <= 500 &&
      note.length <= 1500,
    'Invalid response details.',
  )
  check(JSON.parse(clientRow.property_ids_json).includes(propertyId), 'Property not shared', 404)
  if (visitSlot)
    check(
      mapAgency(db.prepare('SELECT * FROM agencies WHERE id=?').get(clientRow.agency_id)).modules.calendar,
      'Visits unavailable',
      403,
    )
  const propRow = db
    .prepare('SELECT * FROM properties WHERE id = ? AND agency_id = ?')
    .get(propertyId, clientRow.agency_id)
  if (!propRow) return res.status(404).json({ error: 'Property not found' })
  if (!['liked', 'rejected'].includes(status)) return res.status(400).json({ error: 'Invalid status' })

  if (visitSlot) validateSlot(clientRow.agency_id, visitSlot, clientRow.id, propertyId)
  if (visitSlot)
    check(status === 'liked' && propRow.status === 'Available', 'This home is unavailable for visits.')
  const createdVisit = atomic(() => {
    const nowTime = officeTime()
    const responses = JSON.parse(clientRow.responses_json || '{}')
    if (status === 'rejected')
      db.prepare(
        "UPDATE visits SET status='cancelled' WHERE client_id=? AND property_id=? AND status='confirmed'",
      ).run(clientRow.id, propertyId)
    responses[propertyId] = { status, reason, note, visitSlot, updatedAt: nowTime }

    const openedAt = clientRow.opened_at || nowTime
    db.prepare('UPDATE clients SET responses_json = ?, opened_at = ? WHERE id = ?').run(
      JSON.stringify(responses),
      openedAt,
      clientRow.id,
    )

    let createdVisit = null
    if (status === 'liked' && visitSlot) {
      const existing = db
        .prepare("SELECT id FROM visits WHERE client_id = ? AND property_id = ? AND status='confirmed'")
        .get(clientRow.id, propertyId)
      const agencyRow = db.prepare('SELECT owner_name FROM agencies WHERE id = ?').get(clientRow.agency_id)
      if (existing) {
        db.prepare('UPDATE visits SET slot = ?, note = ?, status = ? WHERE id = ?').run(
          visitSlot,
          note || 'Booked directly from client share link.',
          'confirmed',
          existing.id,
        )
        createdVisit = mapVisit(db.prepare('SELECT * FROM visits WHERE id = ?').get(existing.id))
      } else {
        const visitId = `vs-${crypto.randomUUID()}`
        db.prepare(
          `
        INSERT INTO visits (id, agency_id, client_id, client_name, property_id, property_title, slot, agent, status, note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)
      `,
        ).run(
          visitId,
          clientRow.agency_id,
          clientRow.id,
          clientRow.name,
          propertyId,
          propRow.title,
          visitSlot,
          agencyRow?.owner_name || 'Advisor',
          note || 'Booked directly from client share link.',
        )
        createdVisit = mapVisit(db.prepare('SELECT * FROM visits WHERE id = ?').get(visitId))
      }
    }

    return createdVisit
  })
  const updatedClient = mapClient(db.prepare('SELECT * FROM clients WHERE id = ?').get(clientRow.id))
  const toast =
    status === 'liked'
      ? visitSlot
        ? `${clientRow.name} booked a visit for ${propRow.title} (${visitSlot})`
        : `${clientRow.name} liked ${propRow.title}`
      : `${clientRow.name} rejected ${propRow.title}${reason ? ` · ${reason}` : ''}`

  broadcastEvent('BUYER_RESPONSE', clientRow.agency_id, {
    client: updatedClient,
    visit: createdVisit,
    toast,
    tone: status === 'liked' ? 'success' : 'danger',
  })

  res.json({ client: buyerClient(updatedClient) })
})

// ==================== TENANT-SCOPED PROPERTIES CRUD ====================
app.post('/api/properties', requireAuth, idempotent, (req, res) => {
  const p = req.body || {}
  const targetAgencyId = req.user.role === 'admin' ? p.agencyId : req.user.agencyId
  if (!targetAgencyId || !p.title || !p.locality) {
    return res.status(400).json({ error: 'title and locality are required' })
  }
  validateProperty(p, targetAgencyId)
  const photos = p.photos
  if (photos.length === 0) {
    return res.status(400).json({ error: 'Please upload at least 1 photo before saving.' })
  }
  const id = `pr-${crypto.randomUUID()}`
  db.prepare(
    `
    INSERT INTO properties (id, agency_id, title, locality, city, bhk, price, sqft, length_ft,breadth_ft, floor, total_floors, facing, type, status, tag, style_variant, amenities_json, photos_json, video_url, video_name, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  ).run(
    id,
    targetAgencyId,
    String(p.title).trim(),
    String(p.locality).trim(),
    String(p.city || 'Indore').trim(),
    p.bhk || '3 BHK',
    Number(p.price) || 0,
    Number(p.sqft) || 0,
    p.lengthFt,
    p.breadthFt,
    p.floor || 'Ground floor',
    Number(p.totalFloors) || 10,
    p.facing || 'East',
    p.type || 'Apartment',
    p.status || 'Available',
    p.tag || p.type || 'Available',
    p.styleVariant || 'cobalt',
    JSON.stringify(Array.isArray(p.amenities) ? p.amenities : []),
    JSON.stringify(photos),
    p.videoUrl || '',
    p.videoName || '',
    p.description || '',
  )
  const created = mapProperty(db.prepare('SELECT * FROM properties WHERE id = ?').get(id))
  broadcastEvent('PROPERTY_UPSERT', targetAgencyId, { property: created })
  res.status(201).json(created)
})

app.put('/api/properties/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Property not found' })
  if (req.user.role !== 'admin' && existing.agency_id !== req.user.agencyId) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  const p = req.body || {}
  const current = mapProperty(existing)
  const oldMedia = [...current.photos, existing.video_url].filter(Boolean)
  validateProperty(
    { ...current, ...p },
    existing.agency_id,
    existing.length_ft == null && existing.breadth_ft == null,
  )
  const photos = p.photos ?? current.photos
  if (photos.length === 0) {
    return res.status(400).json({ error: 'Please upload at least 1 photo before saving.' })
  }
  db.prepare(
    `
    UPDATE properties SET total_floors=?, facing=?,
      title = ?, locality = ?, city = ?, bhk = ?, price = ?, sqft = ?,length_ft=?,breadth_ft=?, floor = ?,
      type = ?, status = ?, tag = ?, amenities_json = ?, photos_json = ?,
      video_url = ?, video_name = ?, description = ?
    WHERE id = ?
  `,
  ).run(
    p.totalFloors ?? existing.total_floors,
    p.facing ?? existing.facing,
    p.title ?? existing.title,
    p.locality ?? existing.locality,
    p.city ?? existing.city,
    p.bhk ?? existing.bhk,
    Number(p.price ?? existing.price),
    Number(p.sqft ?? existing.sqft),
    p.lengthFt ?? existing.length_ft,
    p.breadthFt ?? existing.breadth_ft,
    p.floor ?? existing.floor,
    p.type ?? existing.type,
    p.status ?? existing.status,
    p.tag ?? existing.tag,
    JSON.stringify(Array.isArray(p.amenities) ? p.amenities : current.amenities),
    JSON.stringify(photos),
    p.videoUrl !== undefined ? p.videoUrl : existing.video_url,
    p.videoName !== undefined ? p.videoName : existing.video_name,
    p.description ?? existing.description,
    req.params.id,
  )
  const updated = mapProperty(db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id))
  removeUnusedMedia(
    existing.agency_id,
    oldMedia.filter((url) => ![...updated.photos, updated.videoUrl].includes(url)),
  )
  broadcastEvent('PROPERTY_UPSERT', existing.agency_id, { property: updated })
  res.json(updated)
})

app.delete('/api/properties/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Property not found' })
  if (req.user.role !== 'admin' && existing.agency_id !== req.user.agencyId) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  const oldMedia = [...mapProperty(existing).photos, existing.video_url].filter(Boolean)
  atomic(() => {
    db.prepare('DELETE FROM visits WHERE property_id=?').run(existing.id)
    db.prepare('DELETE FROM properties WHERE id=?').run(existing.id)
    for (const c of db.prepare('SELECT * FROM clients WHERE agency_id=?').all(existing.agency_id)) {
      const { propertyIds, responses } = mapClient(c)
      if (!propertyIds.includes(existing.id)) continue
      delete responses[existing.id]
      db.prepare('UPDATE clients SET property_ids_json=?, responses_json=? WHERE id=?').run(
        JSON.stringify(propertyIds.filter((id) => id !== existing.id)),
        JSON.stringify(responses),
        c.id,
      )
    }
  })
  removeUnusedMedia(existing.agency_id, oldMedia)
  broadcastEvent('PROPERTY_DELETED', existing.agency_id, { propertyId: req.params.id })
  res.json({ ok: true })
})

// ==================== TENANT-SCOPED CLIENTS, VISITS & WHATSAPP ====================
app.post('/api/clients', requireAuth, idempotent, (req, res) => {
  const c = req.body || {}
  const targetAgencyId = req.user.role === 'admin' ? c.agencyId : req.user.agencyId
  if (!targetAgencyId || !c.name) return res.status(400).json({ error: 'Client name is required' })
  if (!requireValidPhone(c.phone))
    return res.status(400).json({ error: 'Please enter a valid 10-digit phone number' })

  const agency = db.prepare('SELECT * FROM agencies WHERE id = ?').get(targetAgencyId)
  if (!agency) return res.status(404).json({ error: 'Office not found' })

  const id = `cl-${crypto.randomUUID()}`
  const propIds = c.propertyIds || []
  validateSelection(propIds, targetAgencyId)
  const shareToken = crypto.randomBytes(32).toString('base64url')
  const linkExpiresAt = c.linkExpiresAt ? String(c.linkExpiresAt).trim().slice(0, 10) : null
  db.prepare(
    `
    INSERT INTO clients (id, agency_id, name, phone, budget, requirement, share_token, sent_at, opened_at, link_expires_at, property_ids_json, responses_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, '{}')
  `,
  ).run(
    id,
    targetAgencyId,
    String(c.name).trim(),
    String(c.phone).trim(),
    c.budget || '₹50L – ₹1 Cr',
    c.requirement || '',
    shareToken,
    officeTime(),
    linkExpiresAt,
    JSON.stringify(propIds),
  )

  const created = mapClient(db.prepare('SELECT * FROM clients WHERE id = ?').get(id))
  broadcastEvent('CLIENT_CREATED', targetAgencyId, { client: created })
  res.status(201).json(created)
})

app.put('/api/clients/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Client not found' })
  if (req.user.role !== 'admin' && existing.agency_id !== req.user.agencyId) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  const c = req.body || {}
  const nextName = c.name !== undefined ? String(c.name).trim() : existing.name
  const nextPhone = c.phone !== undefined ? String(c.phone).trim() : existing.phone
  if (!nextName) return res.status(400).json({ error: 'Client name is required' })
  if (!requireValidPhone(nextPhone)) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit phone number' })
  }
  const propIds = Array.isArray(c.propertyIds)
    ? c.propertyIds
    : JSON.parse(existing.property_ids_json || '[]')
  validateSelection(propIds, existing.agency_id)
  const responses = Object.fromEntries(
    Object.entries(mapClient(existing).responses).filter(([id]) => propIds.includes(id)),
  )
  const nextExpiresAt =
    c.linkExpiresAt !== undefined
      ? c.linkExpiresAt
        ? String(c.linkExpiresAt).trim().slice(0, 10)
        : null
      : existing.link_expires_at
  db.prepare(
    `
    UPDATE clients SET responses_json=?, name = ?, phone = ?, budget = ?, requirement = ?, link_expires_at = ?, property_ids_json = ? WHERE id = ?
  `,
  ).run(
    JSON.stringify(responses),
    nextName,
    nextPhone,
    c.budget !== undefined ? String(c.budget).trim() || '₹50L – ₹1 Cr' : existing.budget,
    c.requirement !== undefined ? String(c.requirement).trim() : existing.requirement,
    nextExpiresAt,
    JSON.stringify(propIds),
    req.params.id,
  )
  const updated = mapClient(db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id))
  broadcastEvent('CLIENT_UPDATED', existing.agency_id, { client: updated })
  res.json(updated)
})

app.post('/api/clients/:id/rotate', requireAuth, idempotent, (req, res) => {
  const client = db
    .prepare('SELECT * FROM clients WHERE id=? AND agency_id=?')
    .get(req.params.id, req.user.agencyId)
  check(client, 'Client not found', 404)
  const token = crypto.randomBytes(32).toString('base64url')
  db.prepare('UPDATE clients SET share_token=?,opened_at=NULL,sent_at=? WHERE id=?').run(
    token,
    officeTime(),
    client.id,
  )
  broadcastEvent('CLIENT_UPDATED', client.agency_id, {})
  res.json(mapClient(db.prepare('SELECT * FROM clients WHERE id=?').get(client.id)))
})

app.delete('/api/clients/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Client not found' })
  if (req.user.role !== 'admin' && existing.agency_id !== req.user.agencyId) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  atomic(() => {
    db.prepare('DELETE FROM visits WHERE client_id = ?').run(req.params.id)
    db.prepare('DELETE FROM clients WHERE id = ?').run(req.params.id)
    db.prepare('DELETE FROM whatsapp_logs WHERE agency_id=? AND instr(message,?)>0').run(
      existing.agency_id,
      existing.share_token,
    )
  })
  broadcastEvent('CLIENT_DELETED', existing.agency_id, { clientId: req.params.id })
  res.json({ ok: true })
})

app.post('/api/visits', requireAuth, idempotent, (req, res) => {
  const v = req.body || {}
  const targetAgencyId = req.user.role === 'admin' ? v.agencyId : req.user.agencyId
  if (!targetAgencyId || !v.clientName || !v.propertyTitle || !v.slot) {
    return res.status(400).json({ error: 'Missing required visit details' })
  }
  requireModule(targetAgencyId, 'calendar')
  validateSlot(targetAgencyId, v.slot, v.clientId || '', v.propertyId || '')
  check(
    !db
      .prepare("SELECT 1 FROM visits WHERE client_id=? AND property_id=? AND slot=? AND status='confirmed'")
      .get(v.clientId || '', v.propertyId || '', v.slot),
    'Visit already scheduled.',
    409,
  )
  validateSelection([v.propertyId], targetAgencyId)
  check(
    db.prepare('SELECT 1 FROM clients WHERE id=? AND agency_id=?').get(v.clientId || '', targetAgencyId),
    'Invalid client',
  )
  const property = db.prepare('SELECT title,status FROM properties WHERE id=?').get(v.propertyId)
  check(property.status === 'Available', 'This property is not available.')
  const customer = db.prepare('SELECT name FROM clients WHERE id=?').get(v.clientId)
  const id = `vs-${crypto.randomUUID()}`
  db.prepare(
    `
    INSERT INTO visits (id, agency_id, client_id, client_name, property_id, property_title, slot, agent, status, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)
  `,
  ).run(
    id,
    targetAgencyId,
    v.clientId,
    customer.name,
    v.propertyId,
    property.title,
    v.slot,
    v.agent || '',
    v.note || '',
  )
  const created = mapVisit(db.prepare('SELECT * FROM visits WHERE id = ?').get(id))
  broadcastEvent('VISIT_UPSERT', targetAgencyId, { visit: created })
  res.status(201).json(created)
})

app.patch('/api/visits/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM visits WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Visit not found' })
  if (req.user.role !== 'admin' && existing.agency_id !== req.user.agencyId) {
    return res.status(403).json({ error: 'Forbidden' })
  }
  requireModule(existing.agency_id, 'calendar')
  check(['completed', 'cancelled'].includes(req.body.status), 'Invalid visit status')
  db.prepare('UPDATE visits SET status = ? WHERE id = ?').run(
    req.body?.status || existing.status,
    req.params.id,
  )
  const client = db
    .prepare('SELECT * FROM clients WHERE id=? AND agency_id=?')
    .get(existing.client_id, existing.agency_id)
  if (client) {
    const { responses } = mapClient(client)
    const item = responses[existing.property_id]
    if (item?.visitSlot === existing.slot) {
      item.visitSlot = ''
      db.prepare('UPDATE clients SET responses_json=? WHERE id=?').run(JSON.stringify(responses), client.id)
    }
  }
  const updated = mapVisit(db.prepare('SELECT * FROM visits WHERE id = ?').get(req.params.id))
  broadcastEvent('VISIT_UPSERT', existing.agency_id, { visit: updated })
  res.json(updated)
})

app.post('/api/whatsapp-logs', requireAuth, idempotent, (req, res) => {
  const l = req.body || {}
  const targetAgencyId = req.user.role === 'admin' ? l.agencyId : req.user.agencyId
  if (!targetAgencyId || !l.clientName) return res.status(400).json({ error: 'clientName is required' })
  requireModule(targetAgencyId, 'whatsapp')
  const id = `wl-${crypto.randomUUID()}`
  const time = officeTime()
  db.prepare(
    `
    INSERT INTO whatsapp_logs (id, agency_id, client_name, type, message, time)
    VALUES (?, ?, ?, ?, ?, ?)
  `,
  ).run(id, targetAgencyId, l.clientName, l.type || 'Reminder', l.message || '', time)
  const created = mapWaLog(db.prepare('SELECT * FROM whatsapp_logs WHERE id = ?').get(id))
  broadcastEvent('WA_LOG', targetAgencyId, { log: created })
  res.status(201).json(created)
})

// ==================== SUPER ADMIN ONLY (admin.domain.com) ====================
app.post('/api/agencies', requireAdmin, idempotent, (req, res) => {
  const a = req.body || {}
  if (!a.name || !a.city || !a.ownerName || !a.ownerEmail || !a.ownerPassword) {
    return res
      .status(400)
      .json({ error: 'Office name, city, owner name, login email, and password are all required.' })
  }
  if (!requireValidPhone(a.phone)) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit phone number.' })
  }
  if (String(a.ownerPassword).trim().length < 12) {
    return res.status(400).json({ error: 'Owner password must be at least 12 characters.' })
  }
  const existingEmail = db
    .prepare('SELECT id FROM users WHERE lower(email) = lower(?)')
    .get(String(a.ownerEmail).trim())
  if (existingEmail) {
    return res.status(409).json({ error: 'An office login with this email already exists.' })
  }

  const id = `ag-${crypto.randomUUID()}`
  const slugBase =
    String(a.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'office'
  const slug = `${slugBase}-${crypto.randomUUID()}`
  const initials =
    String(a.name)
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'OF'
  const plan = a.plan || 'Pro'
  const mrr = plan === 'Pro' ? 4999 : plan === 'Growth' ? 2999 : 1499
  const modules = { calendar: Boolean(a.modules?.calendar), whatsapp: Boolean(a.modules?.whatsapp) }

  atomic(() => {
    db.prepare(
      `
    INSERT INTO agencies (id, slug, name, initials, city, owner_name, phone, whatsapp, accent, plan, mrr, status, tagline, modules_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
  `,
    ).run(
      id,
      slug,
      String(a.name).trim(),
      initials,
      String(a.city).trim(),
      String(a.ownerName).trim(),
      String(a.phone).trim(),
      normalizePhone(a.phone),
      a.accent || '#1D4ED8',
      plan,
      mrr,
      `Personalized property workspace for ${String(a.name).trim()}, ${String(a.city).trim()}.`,
      JSON.stringify(modules),
    )

    // Create the client office's REAL login account!
    const userId = `usr-${crypto.randomUUID()}`
    db.prepare(
      `
    INSERT INTO users (id, name, email, phone, password_hash, role, agency_id)
    VALUES (?, ?, ?, ?, ?, 'owner', ?)
  `,
    ).run(
      userId,
      String(a.ownerName).trim(),
      String(a.ownerEmail).trim().toLowerCase(),
      String(a.phone).trim(),
      hashPassword(a.ownerPassword),
      id,
    )
  })
  const created = {
    ...mapAgency(db.prepare('SELECT * FROM agencies WHERE id = ?').get(id)),
    ownerEmail: String(a.ownerEmail).trim().toLowerCase(),
  }
  broadcastEvent('AGENCY_UPDATED', id, { agency: created })
  res.status(201).json(created)
})

app.patch('/api/agencies/:id', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT * FROM agencies WHERE id = ?').get(req.params.id)
  if (!existing) return res.status(404).json({ error: 'Agency not found' })
  const p = req.body || {}
  check(p.status === undefined || ['active', 'paused'].includes(p.status))
  const owner = db.prepare("SELECT * FROM users WHERE agency_id=? AND role='owner'").get(existing.id)
  check(owner, 'Office login not found', 409)
  const name = p.name ?? existing.name, city = p.city ?? existing.city
  const ownerName = p.ownerName ?? existing.owner_name, phone = p.phone ?? existing.phone
  const email = (p.ownerEmail ?? owner.email).toLowerCase()
  check([name, city, ownerName].every(v => v.length > 0 && v.length <= 160), 'Enter valid office and owner details.')
  check(requireValidPhone(phone), 'Enter a valid phone number.')
  check(/^\S+@\S+\.\S+$/.test(email) && email.length <= 254, 'Enter a valid login email.')
  check(!db.prepare('SELECT 1 FROM users WHERE lower(email)=? AND id!=?').get(email, owner.id),
    'An account with this email already exists.', 409)
  check(p.ownerPassword === undefined || p.ownerPassword.trim().length >= 12, 'Password must have at least 12 characters.')
  const passwordHash = p.ownerPassword === undefined ? owner.password_hash : hashPassword(p.ownerPassword)
  const modules = { ...mapAgency(existing).modules, ...p.modules }
  const initials = name.split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() || '').join('') || 'OF'
  atomic(() => {
    db.prepare(`UPDATE agencies SET name=?, initials=?, city=?, owner_name=?, phone=?, whatsapp=?, tagline=?,
      accent=?, status=?, plan=?, mrr=?, modules_json=? WHERE id=?`).run(
      name, initials, city, ownerName, phone, normalizePhone(phone),
      name !== existing.name || city !== existing.city ? `Personalized property workspace for ${name}, ${city}.` : existing.tagline,
      p.accent ?? existing.accent, p.status ?? existing.status, p.plan ?? existing.plan,
      p.mrr ?? existing.mrr, JSON.stringify(modules), existing.id)
    db.prepare('UPDATE users SET name=?,phone=?,email=?,password_hash=? WHERE id=?').run(
      ownerName, phone, email, passwordHash, owner.id)
    if (p.status === 'paused' || email !== owner.email || p.ownerPassword !== undefined)
      db.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE agency_id=?)').run(existing.id)
  })
  const updated = { ...mapAgency(db.prepare('SELECT * FROM agencies WHERE id=?').get(existing.id)), ownerEmail: email }
  broadcastEvent('AGENCY_UPDATED', existing.id, { agency: updated })
  res.json(updated)
})

// Hard deletion is scoped to one selected tenant. The database transaction
// revokes access before the durable storage worker removes physical copies.
app.delete('/api/agencies/:id', requireAdmin, (req, res) => {
  const id = req.params.id
  const existing = db.prepare('SELECT * FROM agencies WHERE id=?').get(id)
  check(existing, 'Office not found', 404)
  check(req.body?.confirmName === existing.name, 'Type the exact office name to confirm permanent deletion.')
  check(!db.prepare("SELECT 1 FROM processing WHERE agency=? AND status=0").get(id),
    'This office has media processing in progress. Wait and try again.', 409)
  atomic(() => {
    db.prepare('INSERT OR IGNORE INTO local_deletions(url) SELECT url FROM media WHERE agency_id=?').run(id)
    db.prepare(`DELETE FROM receipts WHERE actor IN (SELECT id FROM users WHERE agency_id=?) OR json_extract(reply,'$.agencyId')=? OR json_extract(reply,'$.client.agencyId')=? OR json_extract(reply,'$.id')=?`).run(id, id, id, id)
    db.prepare('DELETE FROM quotas WHERE agency=?').run(id)
    db.prepare('DELETE FROM processing WHERE agency=?').run(id)
    db.prepare('DELETE FROM agencies WHERE id=?').run(id)
  })
  purgeLocal()
  broadcastEvent('AGENCY_DELETED', id, {})
  res.json({ ok: true, message: 'Office and its records deleted. Remaining storage copies are removed by the storage worker.' })
})

app.patch('/api/admin/credentials', requireAdmin, async (req, res) => {
  const { currentPassword, newEmail, newPassword } = req.body || {}
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.sub)
  if (!user) return res.status(404).json({ error: 'Admin account not found' })
  if (!currentPassword || !(await verifyPassword(currentPassword, user.password_hash)) || !session(req)) {
    return res.status(401).json({ error: 'Current password is incorrect.' })
  }

  const trimmedEmail = String(newEmail || user.email)
    .trim()
    .toLowerCase()
  if (!trimmedEmail || !trimmedEmail.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid admin email.' })
  }

  const conflict = db
    .prepare('SELECT id FROM users WHERE lower(email) = lower(?) AND id != ?')
    .get(trimmedEmail, user.id)
  if (conflict) {
    return res.status(409).json({ error: 'That email is already used by another account.' })
  }

  let nextHash = user.password_hash
  if (newPassword && String(newPassword).length > 0) {
    if (String(newPassword).trim().length < 12) {
      return res.status(400).json({ error: 'New password must be at least 12 characters.' })
    }
    nextHash = hashPassword(String(newPassword))
  }

  db.prepare('UPDATE users SET email = ?, password_hash = ? WHERE id = ?').run(
    trimmedEmail,
    nextHash,
    user.id,
  )

  const updatedUser = {
    id: user.id,
    name: user.name,
    email: trimmedEmail,
    role: user.role,
    agencyId: user.agency_id,
  }
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id)
  issue(req, res, user.id)
  res.json({ user: updatedUser })
})

app.use('/api', (_req, res) => res.status(404).json({ error: 'Route not found' }))
app.use((err, _req, res, _next) => {
  if (err.publicStatus) return res.status(err.publicStatus).json({ error: err.message })
  if (err instanceof multer.MulterError)
    return res.status(400).json({ error: 'Upload one file up to 50 MB.' })
  if (err.status === 413 || err.status === 400)
    return res.status(err.status).json({ error: 'Invalid request body or size.' })
  console.error('[neev-api]', err.code || err.name)
  res.status(500).json({ error: 'Could not complete this request.' })
})

function sweep() {
  try {
    cleanupAbandonedUploads()
    db.prepare('DELETE FROM receipts WHERE expires<?').run(Date.now())
  } catch (e) {
    console.error('Sweep', e.code)
  }
}
setInterval(() => tick().catch((e) => console.error('Storage worker', e.code)), 500).unref()
sweep()
const uploadCleanupTimer = setInterval(sweep, 6 * 60 * 60 * 1000)
uploadCleanupTimer.unref()

const distDir = path.resolve(SERVER_ROOT, '..', 'dist')
if (fs.existsSync(distDir)) {
  app.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y' }),
    (_req, res) => res.sendStatus(404),
  )
  app.use(express.static(distDir))
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

app.listen(CONFIG.port, '127.0.0.1', () => {
  console.log(`Neev API running on http://127.0.0.1:${CONFIG.port}`)
})
