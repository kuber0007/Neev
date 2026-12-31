export function dimensions(p) {
  return p.lengthFt && p.breadthFt ? p.lengthFt + ' ft × ' + p.breadthFt + ' ft' : ''
}
