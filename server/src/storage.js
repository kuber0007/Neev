import { db, atomic } from './db.js'
import { CONFIG } from './config.js'
import { accounts, hash, testAccount, reload } from './providers.js'
import { check } from './guards.js'
import { requireAdmin, session } from './session.js'
import fs from 'node:fs/promises'
import { renameSync, rmSync } from 'node:fs'
import path from 'node:path'
const sql = (s) => db.prepare(s)
const file = (url) => path.join(CONFIG.uploadDir, path.basename(url))
db.exec(`
CREATE TABLE IF NOT EXISTS plan_storage(id INTEGER PRIMARY KEY,main TEXT,backup TEXT,previous TEXT,notice TEXT);
INSERT OR IGNORE INTO plan_storage VALUES(1,'local','','local','');
CREATE TABLE IF NOT EXISTS copies(url TEXT,profile TEXT,state TEXT,tries INTEGER DEFAULT 0,due INTEGER DEFAULT 0,PRIMARY KEY(url,profile));
CREATE INDEX IF NOT EXISTS due_jobs ON copies(state,due);
CREATE TABLE IF NOT EXISTS local_deletions(url TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS quotas(agency TEXT PRIMARY KEY,bytes INTEGER);
CREATE TABLE IF NOT EXISTS media_info(url TEXT PRIMARY KEY REFERENCES media(url) ON DELETE CASCADE,bytes INTEGER,digest TEXT);
CREATE INDEX IF NOT EXISTS media_hash ON media_info(digest);
CREATE INDEX IF NOT EXISTS media_agency ON media(agency_id);
CREATE TRIGGER IF NOT EXISTS purge_media AFTER DELETE ON media BEGIN
 UPDATE copies SET state='remove',due=0,tries=0 WHERE url=old.url;
END;`)
const plan = () => sql('SELECT * FROM plan_storage').get()
function enqueue(id) {
  if (id && id !== 'local')
    sql("INSERT OR IGNORE INTO copies(url,profile,state) SELECT url,?,'waiting' FROM media").run(id)
}
function limit(id) {
  return sql('SELECT bytes FROM quotas WHERE agency=?').get(id)?.bytes ?? 2048 * 1048576
}
export function register(url, agency, bytes, digest) {
  return atomic(() => {
    const other = sql(
      'SELECT m.url FROM media m JOIN media_info i USING(url) WHERE m.agency_id=? AND i.digest=?',
    ).get(agency, digest)
    if (other) {
      sql('UPDATE media SET created_at=? WHERE url=?').run(Date.now(), other.url)
      return other.url
    }
    const used =
      sql('SELECT sum(bytes) AS total FROM media JOIN media_info USING(url) WHERE agency_id=?').get(agency)
        .total || 0
    check(used + bytes <= limit(agency), 'Office storage quota reached.', 413)
    sql('INSERT INTO media(url,agency_id,created_at) VALUES(?,?,?)').run(url, agency, Date.now())
    sql('INSERT INTO media_info VALUES(?,?,?)').run(url, bytes, digest)
    const { main, backup } = plan()
    for (const id of [main, backup])
      if (id && id !== 'local')
        sql("INSERT OR IGNORE INTO copies(url,profile,state) VALUES(?,?,'waiting')").run(url, id)
    return url
  })
}
const failures = new Map()
async function call(id, fn) {
  const d = accounts().get(id)
  if (!d) throw Error('Profile missing')
  const f = failures.get(id) || { count: 0, until: 0 }
  if (f.until > Date.now()) throw Error('Cooling down')
  try {
    const result = await fn(d)
    failures.delete(id)
    return result
  } catch (e) {
    if (++f.count >= 3) f.until = Date.now() + 60000
    failures.set(id, f)
    throw e
  }
}
const pending = new Map()
export async function restore(url) {
  if (pending.has(url)) return pending.get(url)
  if (pending.size >= 4) throw Error('Recovery busy')
  const task = (async () => {
    const digest = sql('SELECT digest FROM media_info WHERE url=?').get(url)?.digest
    const { main } = plan()
    for (const { profile } of sql(
      "SELECT profile FROM copies WHERE url=? AND state='ready' ORDER BY profile=? DESC",
    ).all(url, main)) {
      try {
        const data = await call(profile, async (d) => {
          const b = await d.get(path.basename(url))
          if (hash(b) !== digest) throw Error('Mismatch')
          return b
        })
        const tmp = file(url) + '.' + crypto.randomUUID() + '.part'
        await fs.writeFile(tmp, data)
        if (!sql('SELECT 1 FROM media WHERE url=?').get(url)) {
          await fs.rm(tmp, { force: true })
          break
        }
        renameSync(tmp, file(url))
        return
      } catch {
        sql(
          "UPDATE copies SET state='waiting',due=0,tries=0 WHERE url=? AND profile=? AND state='ready'",
        ).run(url, profile)
      }
    }
    throw Error('Media unavailable')
  })()
  pending.set(url, task)
  try {
    await task
  } finally {
    pending.delete(url)
  }
}
export async function recover(req, res, next) {
  const url = '/uploads' + req.path
  try {
    await fs.access(file(url))
  } catch {
    try {
      await restore(url)
    } catch {
      return res.sendStatus(503)
    }
  }
  res.set('Cache-Control', 'private, no-cache, must-revalidate')
  next()
}
let busy = false,
  indexing = true
export function purgeLocal() {
  for (const { url } of sql('SELECT url FROM local_deletions LIMIT 100').all()) {
    if (!/^\/uploads\/[a-f0-9-]{36}\.(jpg|webp|png|avif|mp4|webm)$/.test(url)) continue
    try {
      if (!sql('SELECT 1 FROM media WHERE url=?').get(url)) rmSync(file(url), { force: true })
      sql('DELETE FROM local_deletions WHERE url=?').run(url)
    } catch (e) {
      console.error('Local media deletion will retry', e.code)
    }
  }
}
export async function tick() {
  if (busy) return
  busy = true
  try {
    purgeLocal()
    const old =
      indexing &&
      sql(
        'SELECT url FROM media LEFT JOIN media_info USING(url) WHERE digest IS NULL ORDER BY created_at LIMIT 1',
      ).get()
    if (!old) indexing = false
    if (old) {
      try {
        const b = await fs.readFile(file(old.url))
        if (sql('SELECT 1 FROM media WHERE url=?').get(old.url))
          sql('INSERT OR IGNORE INTO media_info VALUES(?,?,?)').run(old.url, b.length, hash(b))
      } catch {
        sql('INSERT OR IGNORE INTO media_info VALUES(?,?,?)').run(old.url, 0, 'missing')
      }
    }
    const job = sql(
      "SELECT * FROM copies WHERE state IN ('waiting','remove') AND due<=? ORDER BY due,rowid LIMIT 1",
    ).get(Date.now())
    if (!job) return
    const { url, profile, state, tries } = job,
      n = path.basename(url)
    try {
      if (state === 'remove') {
        await call(profile, (d) => d.del(n))
        sql('DELETE FROM copies WHERE profile=? AND url=?').run(profile, url)
      } else {
        let b
        try {
          b = await fs.readFile(file(url))
        } catch {
          await restore(url)
          b = await fs.readFile(file(url))
        }
        const digest = hash(b)
        let info = sql('SELECT digest FROM media_info WHERE url=?').get(url)
        if (!info && sql('SELECT 1 FROM media WHERE url=?').get(url))
          sql('INSERT INTO media_info VALUES(?,?,?)').run(url, b.length, digest)
        else if (info?.digest === 'missing')
          sql('UPDATE media_info SET digest=?,bytes=? WHERE url=?').run(digest, b.length, url)
        else if (info?.digest !== digest) throw Error('Local mismatch')
        await call(profile, async (d) => {
          await d.put(n, b)
          if (hash(await d.get(n)) !== digest) throw Error('Remote mismatch')
        })
        sql("UPDATE copies SET state='ready',tries=0 WHERE url=? AND profile=? AND state='waiting'").run(
          url,
          profile,
        )
      }
    } catch {
      sql('UPDATE copies SET tries=tries+1,due=?,state=? WHERE url=? AND profile=? AND state=?').run(
        Date.now() + Math.min(3600000, 2000 * 2 ** Math.min(tries, 11)),
        tries >= 5 && state === 'waiting' ? 'failed' : state,
        url,
        profile,
        state,
      )
      const p = plan()
      if (p.main === profile && state === 'waiting' && (tries >= 5 || failures.get(profile)?.count >= 3)) {
        sql('UPDATE plan_storage SET main=?,previous=?,notice=?').run(
          p.previous === profile ? 'local' : p.previous,
          profile,
          'Automatic rollback after copy errors on ' + profile,
        )
        enqueue(plan().main)
      }
    }
  } finally {
    busy = false
  }
}
export function storage(app) {
  app.get('/api/admin/storage', requireAdmin, (req, res) => {
    const rows = sql(
      'SELECT a.id,a.name,count(m.url) AS files,coalesce(sum(i.bytes),0) AS bytes FROM agencies a LEFT JOIN media m ON a.id=m.agency_id LEFT JOIN media_info i ON i.url=m.url GROUP BY a.id',
    ).all()
    const profiles = [...accounts()].map(([id, d]) => ({
      id,
      type: d.type,
      cooling: failures.get(id)?.until > Date.now(),
      ...sql(
        "SELECT count(*) FILTER(WHERE state='ready') AS ready,count(*) FILTER(WHERE state='waiting') AS waiting,count(*) FILTER(WHERE state='failed') AS failed,count(*) FILTER(WHERE state='remove') AS removing,coalesce(sum(CASE WHEN state='ready' THEN bytes ELSE 0 END),0) AS bytes FROM copies LEFT JOIN media_info USING(url) WHERE profile=?",
      ).get(id),
    }))
    res.json({
      ...plan(),
      profiles,
      offices: rows.map((r) => ({ ...r, quota: limit(r.id) })),
      total: rows.reduce((a, r) => a + r.files, 0),
    })
  })
  app.post('/api/admin/storage', requireAdmin, async (req, res) => {
    const { action, id, amount } = req.body
    if (action === 'quota') {
      check(
        sql('SELECT 1 FROM agencies WHERE id=?').get(id) && /^\d{1,7}$/.test(amount) && +amount > 0,
        'Enter a positive MiB limit.',
      )
      sql('INSERT OR REPLACE INTO quotas VALUES(?,?)').run(id, +amount * 1048576)
    } else if (action === 'reload') {
      try {
        await reload()
      } catch {
        check(false, 'Invalid storage configuration.', 400)
      }
    } else {
      check(['test', 'primary', 'backup', 'copy', 'retry', 'rollback', 'retire'].includes(action))
      const before = plan()
      const target = action === 'rollback' ? before.previous : id
      check(target === 'local' || accounts().has(target), 'Unknown storage profile')
      if (action === 'retire') {
        check(
          target !== 'local' && ![before.main, before.backup].includes(target) && !busy,
          'Profile is active, reserved for rollback or busy.',
          409,
        )
        check(
          before.main !== 'local' &&
            !sql(
              "SELECT 1 FROM media m WHERE NOT EXISTS(SELECT 1 FROM copies c WHERE c.url=m.url AND profile=? AND state='ready')",
            ).get(before.main),
          'Verify a complete remote primary before retiring copies.',
          409,
        )
        atomic(() => {
          if (before.previous === target) sql("UPDATE plan_storage SET previous='local'").run()
          sql("UPDATE copies SET state='remove',due=0 WHERE profile=?").run(target)
        })
      } else {
        if (target !== 'local' && action !== 'retry') {
          try {
            await testAccount(target)
            failures.delete(target)
          } catch {
            check(
              false,
              'Storage write, read or delete check failed. Check server credentials and permissions.',
              503,
            )
          }
        }
        check(
          !sql(
            "SELECT 1 FROM copies WHERE profile=? AND state='remove' AND url IN (SELECT url FROM media)",
          ).get(target),
          'Removal still running.',
          409,
        )
        check(session(req)?.sub === req.user.sub, 'Please sign in again.', 401)
        atomic(() => {
          const p = plan()
          if (['primary', 'rollback'].includes(action) && p.main !== target)
            sql(
              "UPDATE plan_storage SET main=?,previous=?,backup=CASE WHEN backup=? THEN '' ELSE backup END,notice=''",
            ).run(target, p.main, target)
          if (action === 'backup') {
            check(target !== p.main || target === 'local', 'Choose a different backup.')
            sql('UPDATE plan_storage SET backup=?').run(target === 'local' ? '' : target)
          }
          if (action !== 'test') {
            enqueue(target)
            sql(
              "UPDATE copies SET state=CASE WHEN state='failed' THEN 'waiting' ELSE state END,tries=0,due=0 WHERE profile=?",
            ).run(target)
            failures.delete(target)
          }
        })
      }
    }
    res.json({ ok: true })
  })
}
