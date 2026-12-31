import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { CONFIG } from './config.js'
import { hashPassword } from './security.js'

fs.mkdirSync(path.dirname(CONFIG.dbPath), { recursive: true })
fs.mkdirSync(CONFIG.uploadDir, { recursive: true })

export const db = new DatabaseSync(CONFIG.dbPath)
db.exec('PRAGMA foreign_keys = ON;')
db.exec('PRAGMA journal_mode = WAL;')

db.exec(`
  CREATE TABLE IF NOT EXISTS agencies (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    initials TEXT NOT NULL,
    city TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    accent TEXT NOT NULL DEFAULT '#1D4ED8',
    plan TEXT NOT NULL DEFAULT 'Pro',
    mrr INTEGER NOT NULL DEFAULT 4999,
    status TEXT NOT NULL DEFAULT 'active',
    tagline TEXT NOT NULL DEFAULT '',
    modules_json TEXT NOT NULL DEFAULT '{"calendar":true,"whatsapp":true}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin')),
    agency_id TEXT REFERENCES agencies(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS properties (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    locality TEXT NOT NULL,
    city TEXT NOT NULL,
    bhk TEXT NOT NULL DEFAULT '3 BHK',
    price INTEGER NOT NULL DEFAULT 0,
    sqft INTEGER NOT NULL DEFAULT 0,
    floor TEXT NOT NULL DEFAULT '',
    total_floors INTEGER NOT NULL DEFAULT 10,
    facing TEXT NOT NULL DEFAULT 'East',
    type TEXT NOT NULL DEFAULT 'Apartment',
    status TEXT NOT NULL DEFAULT 'Available',
    tag TEXT NOT NULL DEFAULT '',
    style_variant TEXT NOT NULL DEFAULT 'cobalt',
    amenities_json TEXT NOT NULL DEFAULT '[]',
    photos_json TEXT NOT NULL DEFAULT '[]',
    video_url TEXT NOT NULL DEFAULT '',
    video_name TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_props_agency ON properties(agency_id);

  CREATE TABLE IF NOT EXISTS clients (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    budget TEXT NOT NULL DEFAULT '',
    requirement TEXT NOT NULL DEFAULT '',
    share_token TEXT UNIQUE NOT NULL,
    sent_at TEXT NOT NULL DEFAULT 'Just now',
    opened_at TEXT,
    link_expires_at TEXT,
    property_ids_json TEXT NOT NULL DEFAULT '[]',
    responses_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_clients_agency ON clients(agency_id);
  CREATE INDEX IF NOT EXISTS idx_clients_token ON clients(share_token);

  CREATE TABLE IF NOT EXISTS visits (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    property_id TEXT NOT NULL,
    property_title TEXT NOT NULL,
    slot TEXT NOT NULL,
    agent TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'confirmed',
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_visits_agency ON visits(agency_id);

  CREATE TABLE IF NOT EXISTS whatsapp_logs (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    client_name TEXT NOT NULL,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    time TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_wa_agency ON whatsapp_logs(agency_id);
`)

// Idempotent column migration for existing SQLite databases
const propertyColumns = db
  .prepare('PRAGMA table_info(properties)')
  .all()
  .map((c) => c.name)
for (const column of ['length_ft', 'breadth_ft']) {
  if (!propertyColumns.includes(column)) db.exec('ALTER TABLE properties ADD COLUMN ' + column + ' REAL')
}
const clientCols = db
  .prepare('PRAGMA table_info(clients)')
  .all()
  .map((c) => c.name)
if (!clientCols.includes('link_expires_at')) {
  db.exec('ALTER TABLE clients ADD COLUMN link_expires_at TEXT')
}

// Row mappers to clean frontend JSON format
export function mapAgency(row) {
  if (!row) return null
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    initials: row.initials,
    city: row.city,
    ownerName: row.owner_name,
    phone: row.phone,
    whatsapp: row.whatsapp,
    accent: row.accent,
    plan: row.plan,
    mrr: row.mrr,
    status: row.status,
    tagline: row.tagline,
    modules: safeJson(row.modules_json, { calendar: true, whatsapp: true }),
  }
}

export function mapProperty(row) {
  if (!row) return null
  return {
    id: row.id,
    agencyId: row.agency_id,
    title: row.title,
    locality: row.locality,
    city: row.city,
    bhk: row.bhk,
    price: row.price,
    sqft: row.sqft,
    lengthFt: row.length_ft,
    breadthFt: row.breadth_ft,
    floor: row.floor,
    totalFloors: row.total_floors,
    facing: row.facing,
    type: row.type,
    status: row.status,
    tag: row.tag,
    styleVariant: row.style_variant,
    amenities: safeJson(row.amenities_json, []),
    photos: safeJson(row.photos_json, []),
    videoUrl: row.video_url || '',
    videoName: row.video_name || '',
    description: row.description,
  }
}

export function mapClient(row) {
  if (!row) return null
  return {
    id: row.id,
    agencyId: row.agency_id,
    name: row.name,
    phone: row.phone,
    budget: row.budget,
    requirement: row.requirement,
    shareToken: row.share_token,
    sentAt: row.sent_at,
    openedAt: row.opened_at,
    linkExpiresAt: row.link_expires_at || '',
    propertyIds: safeJson(row.property_ids_json, []),
    responses: safeJson(row.responses_json, {}),
  }
}

export function mapVisit(row) {
  if (!row) return null
  return {
    id: row.id,
    agencyId: row.agency_id,
    clientId: row.client_id,
    clientName: row.client_name,
    propertyId: row.property_id,
    propertyTitle: row.property_title,
    slot: row.slot,
    agent: row.agent,
    status: row.status,
    note: row.note,
  }
}

export function mapWaLog(row) {
  if (!row) return null
  return {
    id: row.id,
    agencyId: row.agency_id,
    clientName: row.client_name,
    type: row.type,
    message: row.message,
    time: row.time,
  }
}

function safeJson(str, fallback) {
  try {
    return JSON.parse(str)
  } catch {
    return fallback
  }
}

export function seedIfEmpty() {
  const countRow = db.prepare('SELECT COUNT(*) as c FROM agencies').get()
  if (countRow.c > 0) return

  const insAgency = db.prepare(`
    INSERT INTO agencies (id, slug, name, initials, city, owner_name, phone, whatsapp, accent, plan, mrr, status, tagline, modules_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  insAgency.run(
    'ag-nayak',
    'nayak-realty',
    'Nayak Realty',
    'NR',
    'Indore',
    'Rajesh Nayak',
    '+91 98260 44120',
    '919826044120',
    '#1D4ED8',
    'Pro',
    4999,
    'active',
    'Curated homes & commercial spaces across Vijay Nagar, Nipania & AB Road.',
    JSON.stringify({ calendar: true, whatsapp: true }),
  )
  insAgency.run(
    'ag-kavita',
    'kavita-realty',
    'Kavita Realty',
    'KR',
    'Vijay Nagar, Indore',
    'Kavita Deshmukh',
    '+91 98930 77210',
    '919893077210',
    '#0F766E',
    'Growth',
    2999,
    'active',
    'Boutique residential advisory for young families.',
    JSON.stringify({ calendar: true, whatsapp: true }),
  )
  insAgency.run(
    'ag-mehta',
    'mehta-estates',
    'Mehta Estates',
    'ME',
    'Bhopal',
    'Vikram Mehta',
    '+91 94250 31008',
    '919425031008',
    '#C2410C',
    'Growth',
    3499,
    'active',
    'High-value apartments & commercial floors in Arera Colony.',
    JSON.stringify({ calendar: true, whatsapp: false }),
  )

  // Seed real login accounts (passwords hashed with scrypt + random salt)
  const insUser = db.prepare(`
    INSERT INTO users (id, name, email, phone, password_hash, role, agency_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  insUser.run(
    'usr-admin',
    'Platform Admin',
    'admin@neev.app',
    '+91 90000 00000',
    hashPassword('admin123'),
    'admin',
    null,
  )
  insUser.run(
    'usr-nayak',
    'Rajesh Nayak',
    'rajesh@nayakrealty.in',
    '+91 98260 44120',
    hashPassword('demo123'),
    'owner',
    'ag-nayak',
  )
  insUser.run(
    'usr-kavita',
    'Kavita Deshmukh',
    'kavita@kavitarealty.in',
    '+91 98930 77210',
    hashPassword('demo123'),
    'owner',
    'ag-kavita',
  )
  insUser.run(
    'usr-mehta',
    'Vikram Mehta',
    'vikram@mehtaestates.in',
    '+91 94250 31008',
    hashPassword('demo123'),
    'owner',
    'ag-mehta',
  )

  const insProp = db.prepare(`
    INSERT INTO properties (id, agency_id, title, locality, city, bhk, price, sqft, floor, total_floors, facing, type, status, tag, style_variant, amenities_json, photos_json, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const seedProps = [
    [
      'pr-1',
      'ag-nayak',
      'Silver Oak 402',
      'Vijay Nagar',
      'Indore',
      '3 BHK',
      8600000,
      1520,
      '4th floor',
      11,
      'East',
      'Apartment',
      'Available',
      'Ready to move',
      'terracotta',
      ['Lift', 'Car parking', '24×7 security', 'Power backup', 'Semi furnished'],
      'Corner 3 BHK overlooking Vijay Nagar park with good airflow, marble living room, and covered double parking.',
    ],
    [
      'pr-2',
      'ag-nayak',
      'Amrit Residency',
      'AB Road',
      'Indore',
      '2 BHK',
      4800000,
      1090,
      '3rd floor',
      8,
      'North-East',
      'Flat',
      'Available',
      'Prime road',
      'cobalt',
      ['Lift', 'Car parking', '24×7 security', 'Power backup'],
      'Compact, bright 2 BHK two minutes from the AB Road metro line. Great for small families or rental income.',
    ],
    [
      'pr-3',
      'ag-nayak',
      'Sunshine Heights',
      'Nipania',
      'Indore',
      '3 BHK',
      9400000,
      1640,
      '9th floor',
      14,
      'East',
      'Apartment',
      'Available',
      'Best match',
      'obsidian',
      ['Lift', 'Car parking', '24×7 security', 'Power backup', 'Garden', 'Semi furnished'],
      'High-floor sunny flat with wide balcony view, modular kitchen, garden area, and full power backup.',
    ],
    [
      'pr-4',
      'ag-nayak',
      'AB Road Shop',
      'AB Road',
      'Indore',
      'N/A',
      12500000,
      620,
      'Ground floor',
      4,
      'Main road',
      'Shop',
      'Hold',
      'Commercial',
      'sand',
      ['Car parking', 'Main road facing', 'Power backup'],
      'Great ground-floor shop for a showroom with very high daily footfall and wide glass frontage facing AB Road.',
    ],
    [
      'pr-5',
      'ag-nayak',
      'Royal Palms B-7',
      'Super Corridor',
      'Indore',
      '4 BHK',
      16200000,
      2480,
      '12th floor',
      18,
      'East',
      'Penthouse',
      'Available',
      'Luxury',
      'slate',
      ['Lift', 'Car parking', '24×7 security', 'Power backup', 'Garden', 'Semi furnished', 'Club house'],
      'Spacious penthouse with private entrance, open deck lounge, big dining area, and club house access.',
    ],
    [
      'pr-6',
      'ag-nayak',
      'Neelkanth Tower',
      'Palasia',
      'Indore',
      '2 BHK',
      5200000,
      1140,
      '6th floor',
      10,
      'West',
      'Apartment',
      'Available',
      'Central',
      'graphite',
      ['Lift', 'Car parking', '24×7 security', 'Power backup'],
      'Central Palasia home close to markets, clean lobby, wide balconies, and reliable water supply.',
    ],
    [
      'pr-7',
      'ag-nayak',
      'Maple Greens',
      'Bypass Road',
      'Indore',
      '3 BHK',
      7900000,
      1580,
      '5th floor',
      12,
      'North-East',
      'Township',
      'Available',
      'Gated',
      'emerald',
      ['Lift', 'Car parking', '24×7 security', 'Power backup', 'Garden', 'Club house'],
      'Green gated society flat facing a large central lawn with walking track, play area, and safe internal roads.',
    ],
    [
      'pr-8',
      'ag-nayak',
      'Ganga Enclave',
      'Rau',
      'Indore',
      '1 BHK',
      2900000,
      680,
      '1st floor',
      4,
      'East',
      'Studio',
      'Sold',
      'Starter',
      'clay',
      ['Car parking', '24×7 security', 'Power backup'],
      'Low-rise 1 BHK ideal for first-time buyers or investors looking for steady rental demand near colleges.',
    ],
    [
      'pr-k1',
      'ag-kavita',
      'Verdant Terrace',
      'Vijay Nagar',
      'Indore',
      '3 BHK',
      8800000,
      1610,
      '7th floor',
      12,
      'East',
      'Apartment',
      'Available',
      'Featured',
      'emerald',
      ['Lift', 'Car parking', '24×7 security', 'Power backup', 'Garden', 'Semi furnished'],
      'Airy balcony apartment picked for families upgrading inside Vijay Nagar.',
    ],
    [
      'pr-k2',
      'ag-kavita',
      'Solstice Court',
      'Scheme 78',
      'Indore',
      '2 BHK',
      5600000,
      1210,
      '4th floor',
      9,
      'North',
      'Flat',
      'Available',
      'New launch',
      'obsidian',
      ['Lift', 'Car parking', '24×7 security', 'Power backup'],
      'Bright modern home with large sliding doors and a quiet street view.',
    ],
    [
      'pr-m1',
      'ag-mehta',
      'Arera Crest 801',
      'Arera Colony',
      'Bhopal',
      '4 BHK',
      18500000,
      2740,
      '8th floor',
      10,
      'East',
      'Penthouse',
      'Available',
      'Signature',
      'terracotta',
      ['Lift', 'Car parking', '24×7 security', 'Power backup', 'Garden', 'Semi furnished', 'Club house'],
      'Single-floor luxury home overlooking the Upper Lake ridge with wooden finishes.',
    ],
    [
      'pr-m2',
      'ag-mehta',
      'Kolar Heights',
      'Kolar Road',
      'Bhopal',
      '3 BHK',
      6900000,
      1460,
      '5th floor',
      11,
      'North-East',
      'Apartment',
      'Available',
      'Ready',
      'slate',
      ['Lift', 'Car parking', '24×7 security', 'Power backup'],
      'Modern gated complex with spacious bedrooms and basement EV charging.',
    ],
  ]

  for (const p of seedProps) {
    insProp.run(...p.slice(0, 15), JSON.stringify(p[15]), '[]', p[16])
  }

  const insClient = db.prepare(`
    INSERT INTO clients (id, agency_id, name, phone, budget, requirement, share_token, sent_at, opened_at, property_ids_json, responses_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  insClient.run(
    'cl-nikhil',
    'ag-nayak',
    'Nikhil Rathore',
    '+91 98265 10294',
    '₹80L – ₹1 Cr',
    '3 BHK · Vijay Nagar / Nipania',
    'nikhil-nayak-8',
    'Today, 10:15 AM',
    'Today, 10:22 AM',
    JSON.stringify(['pr-1', 'pr-2', 'pr-3', 'pr-4', 'pr-5', 'pr-6', 'pr-7', 'pr-8']),
    JSON.stringify({
      'pr-1': { status: 'liked', note: 'Loved the park corner.', updatedAt: '10:31 AM' },
      'pr-2': {
        status: 'rejected',
        reason: 'Too small',
        note: 'Need a larger master bedroom.',
        updatedAt: '10:27 AM',
      },
      'pr-3': {
        status: 'liked',
        visitSlot: 'Sunday, 11 AM',
        note: 'Bringing family for visit.',
        updatedAt: '10:34 AM',
      },
      'pr-4': { status: 'rejected', reason: 'Far from office', note: '', updatedAt: '10:29 AM' },
      'pr-5': {
        status: 'rejected',
        reason: 'Over budget',
        note: 'Nice property, above ₹1 Cr limit.',
        updatedAt: '10:30 AM',
      },
    }),
  )
  insClient.run(
    'cl-pooja',
    'ag-nayak',
    'Pooja Jain',
    '+91 99812 44019',
    '₹45L – ₹60L',
    '2 BHK · AB Road / Palasia',
    'pooja-nayak-3',
    'Today, 9:40 AM',
    null,
    JSON.stringify(['pr-2', 'pr-4', 'pr-6']),
    '{}',
  )
  insClient.run(
    'cl-arjun',
    'ag-nayak',
    'Arjun Verma',
    '+91 97521 63811',
    '₹70L – ₹90L',
    '3 BHK · East facing',
    'arjun-nayak-3',
    'Yesterday, 6:10 PM',
    'Yesterday, 6:48 PM',
    JSON.stringify(['pr-2', 'pr-4', 'pr-8']),
    JSON.stringify({
      'pr-2': { status: 'rejected', reason: 'Too small', note: '', updatedAt: 'Yesterday' },
      'pr-4': {
        status: 'rejected',
        reason: 'Floor not good',
        note: 'Prefer 5th floor or higher.',
        updatedAt: 'Yesterday',
      },
      'pr-8': { status: 'rejected', reason: 'Location too far', note: '', updatedAt: 'Yesterday' },
    }),
  )
  insClient.run(
    'cl-farhan',
    'ag-nayak',
    'Farhan Ali',
    '+91 98270 29803',
    '₹1.2 Cr+',
    '4 BHK / Penthouse',
    'farhan-nayak-2',
    'Today, 11:05 AM',
    null,
    JSON.stringify(['pr-3', 'pr-5']),
    '{}',
  )
  insClient.run(
    'cl-meena',
    'ag-nayak',
    'Meena Sharma',
    '+91 94253 81722',
    '₹50L – ₹75L',
    '2–3 BHK · Quiet gated society',
    'meena-nayak-3',
    'Yesterday, 2:15 PM',
    'Yesterday, 3:02 PM',
    JSON.stringify(['pr-6', 'pr-7', 'pr-4']),
    '{}',
  )
  insClient.run(
    'cl-rohit',
    'ag-kavita',
    'Rohit Kulkarni',
    '+91 98932 10445',
    '₹70L – ₹95L',
    '3 BHK · Vijay Nagar',
    'rohit-kavita-2',
    'Today, 11:20 AM',
    'Today, 11:28 AM',
    JSON.stringify(['pr-k1', 'pr-k2']),
    JSON.stringify({
      'pr-k1': {
        status: 'liked',
        visitSlot: 'Saturday, 5 PM',
        note: 'Love the balcony.',
        updatedAt: '11:32 AM',
      },
      'pr-k2': { status: 'rejected', reason: 'Too small', note: '', updatedAt: '11:35 AM' },
    }),
  )
  insClient.run(
    'cl-aditi',
    'ag-mehta',
    'Aditi Saxena',
    '+91 94250 98123',
    '₹1 Cr – ₹2 Cr',
    '3–4 BHK · Arera / Shyamla',
    'aditi-mehta-2',
    'Today, 9:05 AM',
    'Today, 9:18 AM',
    JSON.stringify(['pr-m1', 'pr-m2']),
    JSON.stringify({
      'pr-m1': {
        status: 'liked',
        visitSlot: 'Monday, 10:30 AM',
        note: 'Want to check lake view.',
        updatedAt: '9:24 AM',
      },
    }),
  )

  const insVisit = db.prepare(`
    INSERT INTO visits (id, agency_id, client_id, client_name, property_id, property_title, slot, agent, status, note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  insVisit.run(
    'vs-1',
    'ag-nayak',
    'cl-nikhil',
    'Nikhil Rathore',
    'pr-3',
    'Sunshine Heights',
    'Sunday, 11 AM',
    'Rajesh Nayak',
    'confirmed',
    'Client booked via share link. Bringing family.',
  )
  insVisit.run(
    'vs-2',
    'ag-nayak',
    'cl-nikhil',
    'Nikhil Rathore',
    'pr-1',
    'Silver Oak 402',
    'Tuesday, 4:30 PM',
    'Rajesh Nayak',
    'pending',
    'Confirming key availability with owner.',
  )
  insVisit.run(
    'vs-3',
    'ag-kavita',
    'cl-rohit',
    'Rohit Kulkarni',
    'pr-k1',
    'Verdant Terrace',
    'Saturday, 5 PM',
    'Kavita Deshmukh',
    'confirmed',
    'Booked directly from link.',
  )
  insVisit.run(
    'vs-4',
    'ag-mehta',
    'cl-aditi',
    'Aditi Saxena',
    'pr-m1',
    'Arera Crest 801',
    'Monday, 10:30 AM',
    'Vikram Mehta',
    'confirmed',
    'VIP viewing.',
  )

  const insWa = db.prepare(`
    INSERT INTO whatsapp_logs (id, agency_id, client_name, type, message, time)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  insWa.run(
    'wl-1',
    'ag-nayak',
    'Nikhil Rathore',
    'Share Link Sent',
    'Hello Nikhil, Nayak Realty has picked 8 properties for you. Please view the photos and tap Like or Not Interested.',
    'Today, 10:15 AM',
  )
  insWa.run(
    'wl-2',
    'ag-nayak',
    'Pooja Jain',
    'Reminder',
    'Hello Pooja, you have not opened your property link yet. Please take a look when free and share your feedback.',
    'Today, 11:30 AM',
  )
}

db.exec(`
  PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS sessions (
    digest TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS session_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS visit_pair ON visits(client_id,property_id);
  CREATE UNIQUE INDEX IF NOT EXISTS login_email ON users(lower(email));
  CREATE TABLE IF NOT EXISTS media (
    url TEXT PRIMARY KEY, agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL DEFAULT 0
  );
`)
const mediaCols = db
  .prepare('PRAGMA table_info(media)')
  .all()
  .map((column) => column.name)
if (!mediaCols.includes('created_at')) {
  db.exec('ALTER TABLE media ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0')
}
export function atomic(work) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

atomic(() => {
  if (!db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
    if (CONFIG.demo) seedIfEmpty()
    else {
      const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
      const password = process.env.ADMIN_PASSWORD
      if (!/^\S+@\S+\.\S+$/.test(email || '') || !password || password.trim().length < 12)
        throw Error('First startup requires ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters)')
      db.prepare(
        "INSERT INTO users (id,name,email,password_hash,role) VALUES (?, 'Administrator', ?, ?, 'admin')",
      ).run(crypto.randomUUID(), email, hashPassword(password))
    }
  }
  if (
    !CONFIG.demo &&
    db.prepare("SELECT 1 FROM users WHERE id IN ('usr-admin','usr-nayak','usr-kavita','usr-mehta')").get()
  )
    throw Error('Demo database detected. Use a clean production database.')
  if (CONFIG.demo) {
    const examples = {
      1: [0, 1],
      2: [1, 0],
      3: [3, 0],
      4: [4],
      5: [2, 0],
      6: [5, 2],
      7: [6, 1],
      8: [7],
      k1: [2, 1],
      k2: [0, 3],
      m1: [3, 0],
      m2: [1, 2],
    }
    for (const [id, photos] of Object.entries(examples))
      db.prepare("UPDATE properties SET photos_json=? WHERE id=? AND photos_json='[]'").run(
        JSON.stringify(photos.map((i) => '/example-' + i + '.webp')),
        'pr-' + id,
      )
  }
  for (const { id } of db.prepare('SELECT id FROM clients WHERE length(share_token)<43').all())
    db.prepare('UPDATE clients SET share_token=? WHERE id=?').run(
      crypto.randomBytes(32).toString('base64url'),
      id,
    )
})
