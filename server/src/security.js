import { promisify } from 'node:util'
import crypto from 'node:crypto'

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex')
  return `${salt}:${derived}`
}

const derive = promisify(crypto.scrypt)
const dummy = hashPassword(crypto.randomUUID())
export async function verifyPassword(password, stored = dummy) {
  if (!stored || !stored.includes(':')) return false
  const [salt, keyHex] = stored.split(':')
  const derived = await derive(String(password), salt, 64)
  const expected = Buffer.from(keyHex, 'hex')
  if (derived.length !== expected.length) return false
  return crypto.timingSafeEqual(derived, expected)
}

export function normalizePhone(raw) {
  return String(raw || '').replace(/\D/g, '')
}
export function requireValidPhone(raw) {
  return typeof raw === 'string' && /^[+\d ().-]+$/.test(raw) && /^\d{10,15}$/.test(normalizePhone(raw))
}
