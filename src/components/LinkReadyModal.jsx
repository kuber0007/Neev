import { dialogFocus } from '../lib/dialog'
import { whatsappNumber } from '../lib/phone'
import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, Copy, Link2, MessageCircle, Smartphone, X, ArrowRight } from 'lucide-react'

export function LinkReadyModal({
  isOpen,
  client,
  agencyName,
  accent = '#1D4ED8',
  onClose,
  onCopySuccess,
  onSendWhatsApp,
  onPreviewBuyer,
  onGoToLive,
}) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (isOpen) setCopied(false)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!client) return null

  const shareUrl = `${window.location.origin}${window.location.pathname}?share=${client.shareToken}`
  const waMessage = `Hello ${client.name}, ${agencyName} has picked ${client.propertyIds.length} ${
    client.propertyIds.length === 1 ? 'property' : 'properties'
  } for you. Please view the photos and tap Like or Not Interested here: ${shareUrl}`
  const waHref = `https://wa.me/${whatsappNumber(client.phone || '')}?text=${encodeURIComponent(waMessage)}`

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      onCopySuccess?.()
      setTimeout(() => setCopied(false), 2600)
    } catch {
      window.prompt('Copy this buyer link', shareUrl)
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          ref={dialogFocus}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Share link"
          className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-900/55 p-3 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"
          >
            {/* Celebratory Header */}
            <div className="dialog-title relative px-6 py-5 text-white">
              <button
                type="button"
                aria-label="Close popup"
                onClick={onClose}
                className="absolute right-4 top-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm">
                <Link2 className="h-5.5 w-5.5 text-white" />
              </div>
              <h2 className="mt-3 text-[21px] font-extrabold leading-tight tracking-[-0.02em]">
                Share Link Ready!
              </h2>
              <p className="mt-1 text-[12.5px] text-white/85">
                Created for <strong className="text-white">{client.name}</strong> ·{' '}
                {client.propertyIds.length} {client.propertyIds.length === 1 ? 'property' : 'properties'}
                {client.linkExpiresAt ? ` · Ends on ${client.linkExpiresAt}` : ''}
              </p>
            </div>

            <div className="space-y-4 p-6">
              {/* Link Box + Copy Button */}
              <div>
                <label className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.1em] text-slate-500">
                  Client Link
                </label>
                <div className="flex items-center gap-2 rounded-2xl border-2 border-slate-200 bg-slate-50 p-2 pl-3.5">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.target.select()}
                    className="min-w-0 flex-1 truncate bg-transparent text-[12.5px] font-semibold text-slate-800 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[12px] font-extrabold text-white transition-colors ${
                      copied ? 'bg-emerald-600' : 'bg-slate-900 hover:bg-slate-800'
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Primary WhatsApp Share Button */}
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                onClick={() => onSendWhatsApp?.(client, waMessage)}
                className="btn-shimmer flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-[14px] font-extrabold text-white shadow-emerald-glow hover:bg-emerald-700"
              >
                <MessageCircle className="h-5 w-5" />
                Send on WhatsApp
              </a>

              {/* Secondary Actions */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onPreviewBuyer?.(client.shareToken)
                  }}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[12px] font-bold text-slate-800 hover:bg-slate-50"
                >
                  <Smartphone className="h-3.5 w-3.5" style={{ color: accent }} />
                  Open Link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onGoToLive?.()
                  }}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-[12px] font-bold text-slate-800 hover:bg-slate-200"
                >
                  Live Tracker
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
