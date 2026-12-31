export function whatsappNumber(number) {
  const digits = String(number || '').replace(/\D/g, '')
  return digits.length === 10 ? '91' + digits : digits
}
