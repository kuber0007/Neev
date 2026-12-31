import { officeTime } from '../../src/lib/time.js'
import { db } from './db.js'
import { check } from './guards.js'
import { hash } from './providers.js'
import { CONFIG } from './config.js'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
db.exec(`
CREATE TABLE IF NOT EXISTS receipts(actor TEXT,key TEXT,signature TEXT,status INTEGER,reply TEXT,expires INTEGER,PRIMARY KEY(actor,key));
CREATE INDEX IF NOT EXISTS expiry ON receipts(expires);
CREATE TABLE IF NOT EXISTS processing(id TEXT PRIMARY KEY,agency TEXT,filename TEXT,mime TEXT,size INTEGER,result TEXT,status INTEGER,created INTEGER);
`)
export const spool = path.join(CONFIG.uploadDir, '.queue')
fs.mkdirSync(spool, { recursive: true })
export function once(req, res, next) {
  const key = req.get('Idempotency-Key')
  if (!key) return next()
  check(/^[a-z0-9_-]{12,90}$/i.test(key), 'Invalid request identifier')
  if (req.params.token) {
    const row = db
      .prepare(
        "SELECT link_expires_at FROM clients c JOIN agencies a ON a.id=c.agency_id WHERE a.status='active' AND c.share_token=?",
      )
      .get(req.params.token)
    check(row, 'Share link not found', 404)
    check(
      !row.link_expires_at || row.link_expires_at >= officeTime().slice(0, 10),
      'This property link has expired.',
      410,
    )
  }
  const actor = req.user?.sub || 'buyer'
  const signature = hash(req.method + req.originalUrl + JSON.stringify(req.body))
  db.prepare('DELETE FROM receipts WHERE expires<?').run(Date.now())
  const prev = db.prepare('SELECT * FROM receipts WHERE actor=? AND key=?').get(actor, key)
  if (prev) {
    check(prev.signature === signature, 'Request key already used.', 409)
    return res.status(prev.status).json(JSON.parse(prev.reply))
  }
  const send = res.json.bind(res)
  res.json = (data) => {
    if (res.statusCode < 300)
      db.prepare('INSERT OR IGNORE INTO receipts VALUES(?,?,?,?,?,?)').run(
        actor,
        key,
        signature,
        res.statusCode,
        JSON.stringify(data),
        Date.now() + 86400000,
      )
    return send(data)
  }
  next()
}
export function queue(req, res) {
  const { file, user } = req
  check(file, 'Choose a file')
  const id = randomUUID(),
    dest = path.join(spool, id)
  try {
    check(user.agencyId && db.prepare("SELECT 1 FROM agencies WHERE id=? AND status='active'").get(user.agencyId), 'Office unavailable', 403)
    check(
      db.prepare('SELECT count(*) AS n FROM processing WHERE status=0').get().n < 24,
      'Upload queue full. Retry shortly.',
      503,
    )
    fs.renameSync(file.path, dest)
    db.prepare('INSERT INTO processing VALUES(?,?,?,?,?,NULL,0,?)').run(
      id,
      user.agencyId,
      file.originalname.slice(-120),
      file.mimetype,
      file.size,
      Date.now(),
    )
  } catch (e) {
    fs.rmSync(file.path, { force: true })
    fs.rmSync(dest, { force: true })
    throw e
  }
  res.status(202).json({ id })
}
export function status(req, res) {
  const row = db
    .prepare('SELECT result,status FROM processing WHERE id=? AND agency=?')
    .get(req.params.id, req.user.agencyId)
  check(row, 'Upload not found', 404)
  res.status(row.status || 202).json(row.status ? JSON.parse(row.result) : { pending: true })
}
export function startJobs(convert) {
  let running = false
  setInterval(async () => {
    if (running) return
    running = true
    try {
      db.prepare('DELETE FROM processing WHERE status!=0 AND created<?').run(Date.now() - 86400000)
      const row = db.prepare('SELECT * FROM processing WHERE status=0 ORDER BY rowid LIMIT 1').get()
      if (!row) return
      const file = {
        path: path.join(spool, row.id),
        mimetype: row.mime,
        size: row.size,
        originalname: row.filename,
      }
      let result,
        code = 201
      try {
        check(
          db.prepare("SELECT 1 FROM agencies WHERE id=? AND status='active'").get(row.agency),
          'Office unavailable',
          403,
        )
        result = await convert(file, row.agency)
      } catch (e) {
        code = e.publicStatus || 500
        result = { error: e.publicStatus ? e.message : 'Media processing failed.' }
      }
      fs.rmSync(file.path, { force: true })
      db.prepare('UPDATE processing SET status=?,result=? WHERE id=?').run(
        code,
        JSON.stringify(result),
        row.id,
      )
    } catch (e) {
      console.error('Processing queue', e.code)
    } finally {
      running = false
    }
  }, 300).unref()
}
