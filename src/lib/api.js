let currentUser = ''
export function identify(user) {
  currentUser = user?.id || ''
}
async function request(path, options = {}) {
  const headers = { 'X-Neev': '1', 'X-Neev-User': currentUser, ...options.headers }
  if (options.method === 'POST' && !path.includes('/auth/') && !(options.body instanceof FormData))
    headers['Idempotency-Key'] ||= crypto.randomUUID()
  if (!(options.body instanceof FormData) && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  const send = () =>
    fetch(path, {
      signal: AbortSignal.timeout(options.body instanceof FormData ? 360000 : 20000),
      ...options,
      headers,
      body:
        options.body instanceof FormData
          ? options.body
          : options.body !== undefined
            ? JSON.stringify(options.body)
            : undefined,
    })

  let res
  try {
    res = await send()
  } catch (e) {
    if (!headers['Idempotency-Key'] || path.startsWith('/api/admin')) throw e
    res = await send()
  }
  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`
    try {
      const data = await res.json()
      if (data?.error) errMsg = data.error
    } catch {
      // ignore parse failure
    }
    const err = new Error(errMsg)
    err.status = res.status
    throw err
  }

  return res.json()
}

export const api = {
  storage: () => request('/api/admin/storage'),
  manage: (body) =>
    request('/api/admin/storage', { method: 'POST', body, signal: AbortSignal.timeout(150000) }),
  health: () => request('/api/health'),
  logout: () => request('/api/auth/logout', { method: 'POST', body: {} }),
  bootstrap: () => request('/api/bootstrap'),

  // Auth (Login ONLY — no public registration!)
  login: (email, password, portal = 'client') =>
    request('/api/auth/login', { method: 'POST', body: { email, password, portal } }),
  me: () => request('/api/auth/me'),

  // Uploads (real disk multipart upload for photos & videos)
  uploadFile: async (file) => {
    const fd = new FormData()
    fd.append('file', file)
    const job = await request('/api/upload', { method: 'POST', body: fd })
    for (let i = 0; i < 250; i++) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(5000, 400 + i * 300)))
      const result = await request('/api/jobs/' + job.id)
      if (!result.pending) return result
    }
    throw Error('Processing took too long. Please retry.')
  },

  // Properties
  createProperty: (payload) => request('/api/properties', { method: 'POST', body: payload }),
  updateProperty: (id, payload) => request(`/api/properties/${id}`, { method: 'PUT', body: payload }),
  deleteProperty: (id) => request(`/api/properties/${id}`, { method: 'DELETE' }),

  // Clients
  createClient: (payload) => request('/api/clients', { method: 'POST', body: payload }),
  updateClient: (id, payload) => request(`/api/clients/${id}`, { method: 'PUT', body: payload }),
  rotateLink: (id) => request(`/api/clients/${id}/rotate`, { method: 'POST', body: {} }),
  deleteClient: (id) => request(`/api/clients/${id}`, { method: 'DELETE' }),

  // Public Buyer Share Link
  getShare: (token) => request(`/api/public/share/${encodeURIComponent(token)}`),
  respondShare: (token, payload) =>
    request(`/api/public/share/${encodeURIComponent(token)}/respond`, { method: 'POST', body: payload }),

  // Visits & WhatsApp Logs
  createVisit: (payload) => request('/api/visits', { method: 'POST', body: payload }),
  updateVisitStatus: (id, status) => request(`/api/visits/${id}`, { method: 'PATCH', body: { status } }),
  createWaLog: (payload) => request('/api/whatsapp-logs', { method: 'POST', body: payload }),

  // Admin
  createAgency: (payload) => request('/api/agencies', { method: 'POST', body: payload }),
  deleteAgency: (id, confirmName) => request(`/api/agencies/${id}`, { method: 'DELETE', body: { confirmName } }),
  updateAgency: (id, payload) => request(`/api/agencies/${id}`, { method: 'PATCH', body: payload }),
  updateAdminCredentials: (payload) => request('/api/admin/credentials', { method: 'PATCH', body: payload }),
}

export function subscribeEvents(onUpdate) {
  if (typeof EventSource === 'undefined') return () => {}
  const es = new EventSource('/api/events')
  let disconnected = false
  es.onopen = () => {
    if (disconnected) onUpdate({})
    disconnected = false
  }
  es.onerror = () => {
    disconnected = true
    if (es.readyState === EventSource.CLOSED) onUpdate({})
  }
  es.addEventListener('update', (evt) => {
    try {
      const parsed = JSON.parse(evt.data)
      onUpdate(parsed)
    } catch {
      // ignore malformed event
    }
  })
  return () => es.close()
}
