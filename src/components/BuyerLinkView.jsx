import { dimensions } from '../lib/dimensions'
import { dialogFocus } from '../lib/dialog'
import React, { useMemo, useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  Phone,
  Check,
  ChevronLeft,
  ChevronRight,
  Film,
  Heart,
  MapPin,
  Maximize2,
  X,
} from 'lucide-react'
import { useNeev } from '../context/NeevContext'
import { REJECTION_REASONS, formatINR } from '../data/seedData'
import { PropertyArt } from './PropertyArt'

import { visitOptions } from '../lib/time.js'
const FALLBACK_LABELS = ['Elevation', 'Floor Plan', 'Interior', 'Location']
export function BuyerLinkView() {
  const {
    allClients,
    allProperties,
    activeAgency: brand,
    activeShareToken,

    publicShareError,
    recordBuyerResponse,
    setView,
    authUser,
    lang,
    t,
  } = useNeev()

  const client = useMemo(
    () => allClients.find((c) => c.shareToken === activeShareToken) || allClients[0],
    [allClients, activeShareToken],
  )

  const [VISIT_SLOTS] = useState(visitOptions)
  const [saving, setSaving] = useState(false)
  async function submit(payload) {
    if (authUser || saving) return false
    setSaving(true)
    try {
      return await recordBuyerResponse(payload)
    } finally {
      setSaving(false)
    }
  }
  const properties = useMemo(
    () => (client?.propertyIds || []).map((id) => allProperties.find((p) => p.id === id)).filter(Boolean),
    [client, allProperties],
  )

  const [selectedPropId, setSelectedPropId] = useState(properties[0]?.id || null)
  const [slideIdx, setSlideIdx] = useState(0)
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [rejectReasons, setRejectReasons] = useState([])
  const [rejectNote, setRejectNote] = useState('')
  const [showVisitModal, setShowVisitModal] = useState(false)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [selectedSlot, setSelectedSlot] = useState(VISIT_SLOTS[1])
  const [visitNote, setVisitNote] = useState('')

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setShowRejectModal(false)
        setShowVisitModal(false)
        setLightboxOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const activeProp = properties.find((p) => p.id === selectedPropId) || null
  const activeResponse = activeProp ? client?.responses?.[activeProp.id] : null

  // Build slides dynamically: uploaded photos + optional fallback slides
  const slides = useMemo(() => {
    if (!activeProp) return []
    const items = []
    if (Array.isArray(activeProp.photos) && activeProp.photos.length > 0) {
      activeProp.photos.forEach((src, i) => {
        items.push({ kind: 'photo', src, label: i === 0 ? 'Cover Photo' : `Photo ${i + 1}` })
      })
    } else {
      FALLBACK_LABELS.forEach((label, i) => {
        items.push({ kind: 'art', slide: i, label })
      })
    }
    if (activeProp.videoUrl) {
      items.push({ kind: 'video', src: activeProp.videoUrl, label: 'Video Tour' })
    }
    return items
  }, [activeProp])

  const safeSlideIdx = slides.length > 0 ? slideIdx % slides.length : 0
  const currentSlide = slides[safeSlideIdx]

  useEffect(() => {
    const key = (e) => {
      if (!slides.length || showRejectModal || showVisitModal) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        setSlideIdx((i) => (i + (e.key === 'ArrowLeft' ? -1 : 1) + slides.length) % slides.length)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [slides.length, showRejectModal, showVisitModal])
  const summary = useMemo(() => {
    let liked = 0
    let rejected = 0
    properties.forEach((p) => {
      const r = client?.responses?.[p.id]
      if (r?.status === 'liked') liked++
      else if (r?.status === 'rejected') rejected++
    })
    return { liked, rejected, pending: Math.max(0, properties.length - liked - rejected) }
  }, [properties, client])

  const openDetail = (propId) => {
    setSelectedPropId(propId)
    setSlideIdx(0)
  }

  const toggleRejectReason = (label) => {
    setRejectReasons((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
    )
  }

  const handleConfirmReject = async (e) => {
    e.preventDefault()
    if (!activeProp) return
    if (
      !(await submit({
        shareToken: client.shareToken,
        propertyId: activeProp.id,
        status: 'rejected',
        reason: rejectReasons.length > 0 ? rejectReasons.join(', ') : 'Not interested',
        note: rejectNote.trim(),
      }))
    )
      return
    setShowRejectModal(false)
    setRejectReasons([])
    setRejectNote('')
  }

  const handleQuickLike = async () => {
    if (!activeProp || authUser) return
    if (activeResponse?.status === 'liked') {
      if (brand.modules.calendar && activeProp.status === 'Available') setShowVisitModal(true)
      return
    }
    if (
      !(await submit({
        shareToken: client.shareToken,
        propertyId: activeProp.id,
        status: 'liked',
        visitSlot: '',
        note: '',
      }))
    )
      return
    if (brand.modules.calendar && activeProp.status === 'Available') setShowVisitModal(true)
  }

  const handleBookVisit = async (e) => {
    e.preventDefault()
    if (!activeProp) return
    if (
      !(await submit({
        shareToken: client.shareToken,
        propertyId: activeProp.id,
        status: 'liked',
        visitSlot: selectedSlot,
        note: visitNote.trim(),
      }))
    )
      return
    setShowVisitModal(false)
    setVisitNote('')
  }

  if (!client) {
    const isExpired = Boolean(publicShareError?.expired)
    return (
      <div className="hero-mesh flex min-h-[100dvh] items-center justify-center px-4 pt-20 pb-16">
        <div className="card-rich w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center">
          <h2 className="text-[20px] font-extrabold text-slate-900">
            {isExpired ? 'This link has expired' : 'Share link not found'}
          </h2>
          <p className="mt-2 text-[13.5px] text-slate-500">
            {isExpired
              ? `${publicShareError.message} Please ask your property dealer for a fresh link.`
              : 'This buyer link may have expired or been removed. Please ask your property dealer for a fresh link.'}
          </p>
          <button
            type="button"
            onClick={() => (authUser ? setView('agency') : window.location.assign('/'))}
            className="mt-6 inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-2.5 text-[13.5px] font-bold text-white hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Overview
          </button>
        </div>
      </div>
    )
  }

  const p = activeProp
  const index = properties.findIndex((item) => item.id === p?.id)
  const slide = (n) => setSlideIdx((i) => (i + n + slides.length) % slides.length)
  const choose = (id) => {
    openDetail(id)
    setVisitNote('')
    setRejectReasons([])
    setRejectNote('')
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const liked = activeResponse?.status === 'liked'
  const visit = brand.modules.calendar && p?.status === 'Available'
  return (
    <div className="collection">
      <header>
        <div>
          <div className="person">
            <span className="monogram" style={{ background: brand.accent, color: 'white' }}>
              {brand.initials}
            </span>
            <b>{brand.name}</b>
          </div>
          {authUser ? (
            <button className="secondary" onClick={() => setView('agency')}>
              <ArrowLeft />
              Back to my office
            </button>
          ) : (
            <a className="secondary" href={'tel:' + brand.phone}>
              <Phone />
              Call agent
            </a>
          )}
        </div>
      </header>
      <main>
        <div className="section-head">
          <div>
            <small className="overline">
              {authUser ? 'Read-only preview' : 'Prepared for ' + client.name}
            </small>
            <h1>Your shortlist</h1>
          </div>
          <div className="collection-count">
            <Heart size={16} />
            {summary.liked} liked <span /> {summary.pending} to review
          </div>
        </div>
        {p ? (
          <>
            <div className="folio">
              <div className="gallery">
                <div className="hero-image">
                  <AnimatePresence initial={false}>
                    <motion.div
                      className="frame"
                      key={p.id + '-' + safeSlideIdx}
                      initial={{ opacity: 0, scale: 1.035 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.34 }}
                      drag={slides.length > 1 && currentSlide.kind !== 'video' ? 'x' : false}
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.18}
                      onDragEnd={(_, info) => {
                        if (Math.abs(info.offset.x) > 42) slide(info.offset.x > 0 ? -1 : 1)
                      }}
                    >
                      {currentSlide.kind === 'photo' ? (
                        <img src={currentSlide.src} alt={p.title} draggable={false} />
                      ) : currentSlide.kind === 'video' ? (
                        <video
                          playsInline
                          src={currentSlide.src}
                          controls
                          preload="none"
                          poster={activeProp.photos[0]}
                        />
                      ) : (
                        <PropertyArt property={p} slide={currentSlide.slide} accent={brand.accent} />
                      )}
                    </motion.div>
                  </AnimatePresence>
                  <button className="expand" aria-label="Open gallery" onClick={() => setLightboxOpen(true)}>
                    <Maximize2 size={18} />
                  </button>
                  {slides.length > 1 && (
                    <>
                      <button className="slide prev" aria-label="Previous photo" onClick={() => slide(-1)}>
                        <ChevronLeft />
                      </button>
                      <button className="slide next" aria-label="Next photo" onClick={() => slide(1)}>
                        <ChevronRight />
                      </button>
                    </>
                  )}
                </div>
                {slides.length > 1 && (
                  <div className="thumbs">
                    {slides.map((s, i) => (
                      <button
                        key={i}
                        aria-pressed={safeSlideIdx === i}
                        aria-label={s.label}
                        onClick={() => setSlideIdx(i)}
                      >
                        {s.kind === 'photo' ? (
                          <img src={s.src} alt="" />
                        ) : s.kind === 'video' ? (
                          <Film />
                        ) : (
                          <PropertyArt property={p} slide={i} accent={brand.accent} />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <motion.section
                className="facts"
                key={p.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
              >
                <div className="property-meta">
                  <span className={'state ' + p.status}>{p.status}</span>
                  <span>
                    {index + 1} of {properties.length}
                  </span>
                </div>
                <h2>{p.title}</h2>
                <p className="location">
                  <MapPin size={16} />
                  {p.locality}, {p.city}
                </p>
                <strong>{formatINR(p.price)}</strong>
                {dimensions(p) && (
                  <p className="measurement">
                    Length × breadth <b>{dimensions(p)}</b>
                  </p>
                )}
                <div className="spec">
                  <div>
                    <small>Layout</small>
                    <b>{p.bhk === 'N/A' ? p.type : p.bhk}</b>
                  </div>
                  <div>
                    <small>Area</small>
                    <b>{p.sqft.toLocaleString('en-IN')} sq ft</b>
                  </div>
                  <div>
                    <small>Level</small>
                    <b>{p.floor}</b>
                  </div>
                </div>
                <p>{p.description}</p>
                {p.amenities.length > 0 && (
                  <div className="features">
                    {p.amenities.map((a, i) => (
                      <span key={i}>
                        <Check size={14} />
                        {a}
                      </span>
                    ))}
                  </div>
                )}
                {activeResponse && (
                  <div className="decision" role="status">
                    <b>{liked ? 'Liked' : 'Declined'}</b>
                    {activeResponse.visitSlot && (
                      <span>Visit booked · Visit {activeResponse.visitSlot} IST</span>
                    )}
                    {activeResponse.reason && <span>{activeResponse.reason}</span>}
                    {activeResponse.note && <p>{activeResponse.note}</p>}
                  </div>
                )}
                {!authUser && (
                  <div className="decide">
                    <button className="secondary" disabled={saving} onClick={() => setShowRejectModal(true)}>
                      <X />
                      Not Interested
                    </button>
                    <button
                      className="action"
                      disabled={saving || (liked && !visit)}
                      onClick={handleQuickLike}
                    >
                      <motion.span
                        key={String(liked)}
                        initial={{ scale: 0.7 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 13 }}
                      >
                        <Heart fill={liked ? 'currentColor' : 'none'} />
                      </motion.span>
                      {liked
                        ? visit
                          ? activeResponse.visitSlot
                            ? 'Reschedule'
                            : 'Plan a visit'
                          : 'Liked'
                        : t.likeBtn}
                    </button>
                  </div>
                )}
              </motion.section>
            </div>
            {properties.length > 1 && (
              <section className="others">
                <h2>More on your list</h2>
                <div>
                  {properties
                    .filter((item) => item.id !== p.id)
                    .map((item) => (
                      <button key={item.id} onClick={() => choose(item.id)}>
                        {item.photos[0] ? (
                          <img src={item.photos[0]} alt="" loading="lazy" />
                        ) : (
                          <PropertyArt property={item} slide={0} accent={brand.accent} />
                        )}
                        <b>{item.title}</b>
                        <small>
                          {formatINR(item.price)} · {item.locality}
                          {dimensions(item) && ' · ' + dimensions(item)}
                        </small>
                      </button>
                    ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <p>Your agent hasn’t added properties yet.</p>
        )}
      </main>
      {/* Reject Modal */}
      <AnimatePresence>
        {showRejectModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            ref={dialogFocus}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Feedback"
            className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-3 backdrop-blur-xs sm:items-center"
          >
            <motion.form
              initial={{ scale: 0.94, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: 20 }}
              onSubmit={handleConfirmReject}
              className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[17px] font-extrabold text-slate-900">{t.rejectTitle}</h3>
                  <p className="mt-0.5 text-[11.5px] text-slate-500">
                    Select one or more reasons so we can send better matches.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRejectModal(false)}
                  className="cursor-pointer rounded-full p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {REJECTION_REASONS.map((r) => {
                  const label = lang === 'hi' ? r.labelHi : r.labelEn
                  const selected = rejectReasons.includes(label)
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => toggleRejectReason(label)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-[12px] font-bold transition-colors ${
                        selected
                          ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-rose-300'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      {label}
                    </button>
                  )
                })}
              </div>

              {rejectReasons.length > 0 && (
                <div className="mt-3 text-[11px] font-bold text-rose-600">
                  {rejectReasons.length} {rejectReasons.length === 1 ? 'reason' : 'reasons'} selected
                </div>
              )}

              <textarea
                rows={2}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                maxLength={1500}
                placeholder={t.rejectPlaceholder}
                className="mt-4 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 p-3 text-[13px] outline-none"
              />

              <button
                type="submit"
                disabled={saving}
                className="mt-3.5 min-h-[48px] w-full cursor-pointer rounded-2xl bg-rose-600 text-[13.5px] font-extrabold text-white hover:bg-rose-700"
              >
                {t.sendFeedback}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Visit Booking Modal */}
      <AnimatePresence>
        {showVisitModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            ref={dialogFocus}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Site visit"
            className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-3 backdrop-blur-xs sm:items-center"
          >
            <motion.form
              initial={{ scale: 0.94, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: 20 }}
              onSubmit={handleBookVisit}
              className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl"
            >
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[10.5px] font-extrabold text-emerald-800">
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
                {t.likedHeart}
              </div>
              <h3 className="mt-2 text-[18px] font-extrabold text-slate-900">{t.visitTitle}</h3>
              <p className="mt-0.5 text-[12px] text-slate-500">{t.visitSub} All times are IST.</p>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {VISIT_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    className={`cursor-pointer rounded-xl border-2 px-3 py-2.5 text-[12px] font-bold transition-all ${
                      selectedSlot === slot
                        ? 'border-emerald-500 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>

              <input
                maxLength={1500}
                value={visitNote}
                onChange={(e) => setVisitNote(e.target.value)}
                placeholder="Optional note (e.g. coming with family)"
                className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] outline-none"
              />

              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[48px] w-full cursor-pointer rounded-2xl text-[13.5px] font-extrabold text-white"
                  style={{ backgroundColor: brand.accent }}
                >
                  {t.confirmVisit}
                </button>
                <button
                  type="button"
                  onClick={() => setShowVisitModal(false)}
                  className="w-full cursor-pointer rounded-xl py-2 text-[12.5px] font-bold text-slate-500 hover:text-slate-900"
                >
                  {t.skipVisit}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Fullscreen Image Lightbox for Buyer View */}
      <AnimatePresence>
        {lightboxOpen && activeProp && currentSlide && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxOpen(false)}
            ref={dialogFocus}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Gallery"
            className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-slate-950/94 p-4 backdrop-blur-md"
          >
            {/* Top Bar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="mb-4 flex w-full max-w-5xl items-center justify-between text-white"
            >
              <div>
                <div className="text-[16px] font-extrabold">{activeProp.title}</div>
                <div className="text-[12px] text-white/70">
                  {currentSlide.label} · {safeSlideIdx + 1} of {slides.length}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close fullscreen view"
                onClick={() => setLightboxOpen(false)}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Main Media Stage */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[78dvh] w-full max-w-5xl items-center justify-center overflow-hidden rounded-2xl bg-black"
            >
              {currentSlide.kind === 'photo' && (
                <img
                  src={currentSlide.src}
                  alt={activeProp.title}
                  className="max-h-[78dvh] w-auto max-w-full object-contain"
                />
              )}
              {currentSlide.kind === 'art' && (
                <div className="aspect-[16/10] w-full max-w-4xl">
                  <PropertyArt property={activeProp} slide={currentSlide.slide} accent={brand.accent} />
                </div>
              )}
              {currentSlide.kind === 'video' && (
                <video
                  playsInline
                  src={currentSlide.src}
                  controls
                  autoPlay
                  className="max-h-[78dvh] w-full bg-black object-contain"
                />
              )}

              {slides.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() => setSlideIdx((s) => (s - 1 + slides.length) % slides.length)}
                    className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-xl hover:bg-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => setSlideIdx((s) => (s + 1) % slides.length)}
                    className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-xl hover:bg-white"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
