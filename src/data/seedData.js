export const REJECTION_REASONS = [
  { id: 'budget', labelHi: 'Over budget', labelEn: 'Over budget' },
  { id: 'location', labelHi: 'Location too far', labelEn: 'Location too far' },
  { id: 'size', labelHi: 'Too small', labelEn: 'Too small' },
  { id: 'floor', labelHi: 'Floor not good', labelEn: 'Floor not good' },
  { id: 'office', labelHi: 'Far from office', labelEn: 'Far from office' },
  { id: 'layout', labelHi: 'Didn’t like layout', labelEn: 'Didn’t like layout' },
]

export const PROPERTY_TYPES = [
  'Apartment',
  'Flat',
  'Villa',
  'Plot',
  'Shop',
  'Office',
  'Showroom',
  'Penthouse',
  'Studio',
  'Township',
]

export const BHK_OPTIONS = ['1 RK', '1 BHK', '2 BHK', '3 BHK', '4 BHK', '5+ BHK', 'N/A']

export const PROPERTY_STATUS_OPTIONS = ['Available', 'Hold', 'Sold']

export const AMENITY_OPTIONS = [
  'Lift',
  'Car parking',
  '24×7 security',
  'Power backup',
  'Garden',
  'Semi furnished',
  'Club house',
  'Corner plot',
  'Main road facing',
]

export const ACCENT_PRESETS = [
  { name: 'Royal Cobalt', hex: '#1D4ED8' },
  { name: 'Forest Jade', hex: '#0F766E' },
  { name: 'Vermilion', hex: '#C2410C' },
  { name: 'Obsidian Gold', hex: '#B45309' },
  { name: 'Slate Plum', hex: '#6D28D9' },
  { name: 'Signal Crimson', hex: '#BE123C' },
]

const ENGLISH_COPY = {
  liked: 'Liked',
  likeBtn: 'Like',
  rejected: 'Rejected',
  rejectBtn: 'Not Interested',
  pending: 'Pending',
  reasonPrefix: 'Reason',
  likedHeart: 'Shortlisted',
  formFilled: 'Visit booked',
  rejectTitle: 'Why didn’t you like it?',
  rejectSub: 'Quick feedback helps us send you better options next time.',
  rejectPlaceholder: 'Anything else you want to share?',
  sendFeedback: 'Send Feedback',
  inThisFlat: 'Amenities',
  visitTitle: 'Book a site visit?',
  visitSub: 'Pick a time slot to see this property in person.',
  confirmVisit: 'Confirm Visit',
  skipVisit: 'Skip for now',
  followUpTitle: 'Follow-up list',
  followUpSub: 'Who to contact first today',
  call: 'Call',
  whatsapp: 'WhatsApp',
  details: 'Details',
  flatsSent: 'properties sent',
  notOpened: 'Link not opened yet',
  viewedOnly: 'Viewed only, no likes',
  allRejected: 'Rejected all with reasons',
  liveDashboard: 'LIVE',
}

export const COPY = {
  en: ENGLISH_COPY,
  hi: ENGLISH_COPY,
}

export function formatINR(amountInRupees) {
  const num = Number(amountInRupees) || 0
  if (num >= 10000000) {
    const cr = num / 10000000
    return `₹${parseFloat(cr.toFixed(2))} Cr`
  }
  const lakh = num / 100000
  return `₹${parseFloat(lakh.toFixed(2))} Lakh`
}

export const INITIAL_STATE = { agencies: [], properties: [], clients: [], visits: [], whatsappLogs: [] }
