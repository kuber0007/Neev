// Both portals use Indian civil time, independent of the browser/server timezone.
export function officeTime(timestamp = Date.now()) {
  return new Date(timestamp + 330 * 60000).toISOString().slice(0, 16).replace('T', ' ')
}
export function visitOptions() {
  return ['11:00', '16:00', '11:00', '16:00'].map(
    (time, i) => officeTime(Date.now() + (1 + Math.floor(i / 2)) * 86400000).slice(0, 10) + ' ' + time,
  )
}
