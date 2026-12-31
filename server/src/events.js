import { session } from './session.js'
const subscribers = new Set()
export function addSseClient(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
  })
  res.write(': connected\n\n')
  const entry = { req, res }
  subscribers.add(entry)
  const timer = setInterval(() => {
    if (!session(req) || !res.write(': ping\n\n')) res.end()
  }, 25000)
  res.once('close', () => {
    clearInterval(timer)
    subscribers.delete(entry)
  })
}
export function broadcastEvent(type, agencyId, payload) {
  for (const { req, res } of subscribers) {
    if (req.user.role !== 'admin' && agencyId !== req.user.agencyId) continue
    if (!session(req)) {
      res.end()
      continue
    }
    const event = { type, agencyId, payload: { toast: payload.toast, tone: payload.tone } }
    if (!res.write('event: update\ndata: ' + JSON.stringify(event) + '\n\n')) res.end()
  }
}
