import { execFileSync } from 'node:child_process'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, rm, rename, writeFile } from 'node:fs/promises'
import { start, email, password } from './harness.js'
import { visitOptions } from '../src/lib/time.js'
test('office lifecycle, listing, buyer feedback, visits and session revocation', async (t) => {
  const app = await start(4398)
  t.after(() => app.close())
  function browser() {
    let cookie = ''
    const request = async (method, url, status, body, key) => {
      const multi = body instanceof FormData
      const response = await fetch(app.base + '/api/' + url, {
        method,
        headers: {
          cookie,
          ...(key ? { 'Idempotency-Key': key } : {}),
          origin: app.base,
          'x-neev': '1',
          ...(!multi && body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: multi ? body : JSON.stringify(body),
      })
      let data = await response.json()
      if (url === 'upload' && response.status === 202) {
        const id = data.id
        while (true) {
          await new Promise((r) => setTimeout(r, 200))
          const result = await fetch(app.base + '/api/jobs/' + id, { headers: { cookie } })
          if (result.status === 202) continue
          data = await result.json()
          assert.equal(result.status, status, data.error)
          return data
        }
      }
      assert.equal(response.status, status, method + ' ' + url + ' ' + (data.error || ''))
      if (response.headers.has('set-cookie')) {
        const header = response.headers.getSetCookie().at(-1)
        assert.match(header, /HttpOnly/)
        cookie = header.split(';')[0]
      }
      return data
    }
    request.range = (host, url) => fetch(host + url, { headers: { cookie, range: 'bytes=0-19' } })
    request.media = async (url) => (await fetch(app.base + url, { headers: { cookie } })).status
    request.mediaBytes = async (url) => {
      const response = await fetch(app.base + url, { headers: { cookie } })
      return Buffer.from(await response.arrayBuffer())
    }
    return request
  }

  const admin = browser(),
    owner = browser(),
    buyer = browser(),
    other = browser()
  await buyer('GET', 'events', 401)
  await buyer('GET', 'public/showcase', 404)
  const anonymousUpload = new FormData()
  anonymousUpload.append('file', new Blob(['private'], { type: 'text/plain' }), 'private.txt')
  await buyer('POST', 'upload', 401, anonymousUpload)
  await admin('POST', 'auth/login', 200, { email, password, portal: 'admin' })
  const office = {
    name: 'Palm',
    city: 'Indore',
    ownerName: 'Test Owner',
    phone: '9999999999',
    ownerEmail: 'owner@example.test',
    ownerPassword: password,
    modules: { calendar: true, whatsapp: true },
  }
  const agency = await admin('POST', 'agencies', 201, office, 'test-key-123456')
  assert.equal((await admin('POST', 'agencies', 201, office, 'test-key-123456')).id, agency.id)
  await admin('POST', 'agencies', 409, { ...office, city: 'Pune' }, 'test-key-123456')
  await admin('POST', 'agencies', 409, office)
  await admin('POST', 'agencies', 201, { ...office, ownerEmail: 'other@example.test' })
  await owner('POST', 'auth/login', 200, { email: office.ownerEmail, password, portal: 'client' })
  await other('POST', 'auth/login', 200, { email: 'other@example.test', password, portal: 'client' })
  const form = new FormData()
  form.append('file', new Blob([await readFile('public/villa.webp')], { type: 'image/webp' }), 'villa.webp')
  const uploadedImage = await owner('POST', 'upload', 201, form)
  const { url } = uploadedImage
  assert.equal(uploadedImage.mimeType, 'image/webp')
  assert.match(url, /^\/uploads\/[a-f0-9-]{36}\.webp$/)
  assert.ok(uploadedImage.size > 0)
  const again = await owner('POST', 'upload', 201, form)
  assert.equal(again.url, url)
  const storedBytes = await owner.mediaBytes(url)
  assert.equal(storedBytes.subarray(0, 4).toString(), 'RIFF')
  assert.equal(storedBytes.subarray(8, 12).toString(), 'WEBP')
  const invalidImage = new FormData()
  invalidImage.append('file', new Blob(['not an image'], { type: 'image/jpeg' }), 'fake.jpg')
  await owner('POST', 'upload', 400, invalidImage)
  assert.equal((await fetch(app.base + url)).status, 404)
  const fixture = app.dir + '/tour.webm'
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=s=1440x810:r=24:d=1',
      '-f',
      'lavfi',
      '-i',
      'sine=duration=1',
      '-c:v',
      'libvpx-vp9',
      '-deadline',
      'realtime',
      '-cpu-used',
      '8',
      '-b:v',
      '6M',
      '-c:a',
      'libopus',
      '-f',
      'webm',
      fixture,
    ],
    { maxBuffer: 5000000 },
  )
  const clip = await readFile(fixture)
  const tour = new FormData()
  tour.append('file', new Blob([clip], { type: 'video/webm' }), 'tour.webm')
  const converted = await owner('POST', 'upload', 201, tour)
  const mp4 = await owner.mediaBytes(converted.url)
  assert.equal(converted.mimeType, 'video/mp4')
  assert.equal(mp4.length, converted.size)
  assert.ok(mp4.indexOf('moov') > 0 && mp4.indexOf('moov') < mp4.indexOf('mdat'))
  const tracks = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', app.dir + converted.url]),
  ).streams
  assert.equal(tracks[0].codec_name, 'h264')
  assert.equal(tracks[0].width, 1280)
  assert.equal(tracks[1].codec_name, 'aac')
  console.log('Tour bytes', clip.length, mp4.length)
  const prop = {
    title: 'Villa',
    locality: 'Garden',
    price: 10000000,
    lengthFt: 40,
    breadthFt: 30.5,
    sqft: 1234,
    photos: [url],
  }
  const home = await owner('POST', 'properties', 201, { ...prop, videoUrl: converted.url })
  const second = await owner('POST', 'properties', 201, { ...prop, title: 'Second' })
  await owner('PUT', 'properties/' + home.id, 200, { price: 11000000 })
  await other('PUT', 'properties/' + home.id, 403, { price: 11000000 })
  const details = { name: 'Example', phone: '9123456789', propertyIds: [home.id] }
  await other('POST', 'clients', 400, details)
  const client = await owner('POST', 'clients', 201, details)
  const link = 'public/share/' + client.shareToken
  const data = await buyer('GET', link, 200)
  assert.equal(await buyer.media(converted.url), 200)
  assert.equal(await other.media(converted.url), 404)
  await other('GET', 'admin/storage', 403)
  const reader = await app.reader()
  const burst = await Promise.all(
    Array.from({ length: 24 }, (_, i) => buyer.range(i % 2 ? reader : app.base, converted.url)),
  )
  for (const r of burst) {
    assert.equal(r.status, 206)
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), mp4.subarray(0, 20))
  }
  assert.equal((await other.range(reader, converted.url)).status, 404)
  for (const id of ['alpha', 'beta']) {
    await admin('POST', 'admin/storage', 200, { id, action: 'primary' })
    for (let i = 0; i < 50; i++) {
      const info = await admin('GET', 'admin/storage', 200)
      if (info.profiles.find((p) => p.id === id).ready >= 2) break
      await new Promise((r) => setTimeout(r, 250))
    }
    assert.deepEqual(await readFile(app.dir + '/' + id[0] + '/' + url.split('/').pop()), storedBytes)
    assert.deepEqual(await readFile(app.dir + '/' + id[0] + '/' + converted.url.split('/').pop()), mp4)
  }
  await rm(app.dir + url)
  await rm(app.dir + '/b/' + url.split('/').pop())
  assert.deepEqual(await buyer.mediaBytes(url), storedBytes)
  await admin('POST', 'admin/storage', 200, { action: 'rollback' })
  assert.equal((await admin('GET', 'admin/storage', 200)).main, 'alpha')
  await admin('POST', 'admin/storage', 200, { action: 'quota', id: agency.id, amount: '1' })
  assert.equal(
    (await admin('GET', 'admin/storage', 200)).offices.find((o) => o.id === agency.id).quota,
    1048576,
  )
  await rename(app.dir + '/a', app.dir + '/saved-a')
  await writeFile(app.dir + '/a', 'simulate unavailable volume')
  const third = new FormData()
  third.append(
    'file',
    new Blob([await readFile('public/example-1.webp')], { type: 'image/webp' }),
    'extra.webp',
  )
  await owner('POST', 'upload', 201, third)
  for (let i = 0; i < 25; i++) {
    if ((await admin('GET', 'admin/storage', 200)).notice) break
    await new Promise((r) => setTimeout(r, 500))
  }
  const rolled = await admin('GET', 'admin/storage', 200)
  assert.match(rolled.notice, /Automatic rollback/)
  assert.equal(rolled.main, 'beta')
  await rm(app.dir + '/a')
  await rename(app.dir + '/saved-a', app.dir + '/a')
  await admin('POST', 'admin/storage', 200, { action: 'retry', id: 'alpha' })
  assert.equal(await buyer.media(url), 200)
  assert.equal(await other.media(url), 404)
  assert.equal(data.properties[0].breadthFt, 30.5)
  assert.equal(data.properties[0].lengthFt, 40)
  assert.equal(data.properties.length, 1)
  assert.equal(data.properties[0].price, 11000000)
  assert.equal(data.client.phone, undefined)
  assert.equal(data.agency.mrr, undefined)
  await buyer('POST', link + '/respond', 404, { propertyId: second.id, status: 'liked' })
  const booking = { propertyId: home.id, status: 'liked', visitSlot: visitOptions()[0] }
  for (let i = 0; i < 2; i++) await buyer('POST', link + '/respond', 200, booking)
  const { visits } = await owner('GET', 'bootstrap', 200)
  assert.equal(visits.length, 1)
  await owner('PATCH', 'visits/' + visits[0].id, 200, { status: 'completed' })
  await buyer('POST', link + '/respond', 200, { propertyId: home.id, status: 'rejected', reason: 'Location' })
  await owner('POST', 'whatsapp-logs', 201, { clientName: 'Example', message: 'Follow up' })
  await owner('PUT', 'clients/' + client.id, 200, { linkExpiresAt: '2020-01-01' })
  await buyer('GET', link, 410)
  assert.equal(await buyer.media(url), 404)
  await buyer('POST', link + '/respond', 410, booking)
  await owner('PUT', 'clients/' + client.id, 200, { linkExpiresAt: '' })
  await owner('DELETE', 'properties/' + home.id, 200)
  assert.equal(await owner.media(converted.url), 404)
  const updated = await buyer('GET', link, 200)
  assert.deepEqual(updated.client.responses, {})
  assert.deepEqual(updated.properties, [])
  await owner('DELETE', 'properties/' + second.id, 200)
  assert.equal(await owner.media(url), 404)
  await admin('PATCH', 'agencies/' + agency.id, 200, { status: 'paused' })
  await buyer('GET', link, 404)
  await owner('GET', 'bootstrap', 401)
  await admin('PATCH', 'agencies/' + agency.id, 200, { status: 'active' })
  await owner('GET', 'bootstrap', 401)
  await owner('POST', 'auth/login', 200, { email: office.ownerEmail, password, portal: 'client' })
  const replacement = await owner('POST', 'clients/' + client.id + '/rotate', 200, {})
  await buyer('GET', link, 404)
  await buyer('GET', 'public/share/' + replacement.shareToken, 200)
  await owner('DELETE', 'clients/' + client.id, 200)
  await buyer('GET', 'public/share/' + replacement.shareToken, 404)
  await buyer('GET', link, 404)
  await admin('PATCH', 'admin/credentials', 200, { currentPassword: password, newPassword: password + '2' })
  await admin('POST', 'auth/logout', 200, {})
  await admin('GET', 'bootstrap', 401)
})

test('production configuration, cookie flags and origin enforcement', async (t) => {
  const app = await start(4397, true)
  t.after(() => app.close())
  const login = (origin) =>
    fetch(app.base + '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, portal: 'admin' }),
      headers: { origin, 'Content-Type': 'application/json', 'x-neev': '1' },
    })
  assert.equal((await login('https://unlisted.example.com')).status, 403)
  const response = await login('https://office.example.com')
  assert.equal(response.status, 200)
  const cookie = response.headers.getSetCookie().at(-1)
  for (const flag of ['__Host-neev=', 'HttpOnly', 'Secure', 'SameSite=Lax']) assert.ok(cookie.includes(flag))
  const boot = await fetch(app.base + '/api/bootstrap', { headers: { cookie: cookie.split(';')[0] } })
  assert.deepEqual(await boot.json(), { agencies: [] })
  assert.equal(boot.headers.get('cache-control'), 'no-store')
  assert.ok(boot.headers.has('content-security-policy'))
})
