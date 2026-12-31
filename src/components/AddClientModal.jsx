import { dimensions } from '../lib/dimensions'
import { dialogFocus } from '../lib/dialog'
import { officeTime } from '../lib/time'
import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, UserPlus, Pencil, Trash2, Check } from 'lucide-react'
import { formatINR } from '../data/seedData'

export function AddClientModal({
  isOpen,
  mode = 'add',
  client = null,
  properties = [],
  accent = '#1D4ED8',
  onClose,
  onCreate,
  onSave,
  onDelete,
}) {
  const isEdit = mode === 'edit' && Boolean(client)

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [budget, setBudget] = useState('₹60L – ₹1 Cr')
  const [requirement, setRequirement] = useState('')
  const [linkExpiresAt, setLinkExpiresAt] = useState('')
  const [pickedIds, setPickedIds] = useState([])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setConfirmDelete(false)
    setPhoneError('')
    if (isEdit && client) {
      setName(client.name || '')
      setPhone(client.phone || '')
      setBudget(client.budget || '₹60L – ₹1 Cr')
      setRequirement(client.requirement || '')
      setLinkExpiresAt(client.linkExpiresAt || '')
      setPickedIds(Array.isArray(client.propertyIds) ? client.propertyIds : [])
    } else {
      setName('')
      setPhone('')
      setBudget('₹60L – ₹1 Cr')
      setRequirement('')
      setLinkExpiresAt('')
      setPickedIds(properties.slice(0, 3).map((p) => p.id))
    }
  }, [isOpen, isEdit, client])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  const toggleProp = (id) => {
    setPickedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 10) {
      setPhoneError('Please enter a valid 10-digit phone number.')
      return
    }
    setPhoneError('')
    setSubmitting(true)
    const payload = {
      name: name.trim(),
      phone: phone.trim(),
      budget: budget.trim() || '₹50L – ₹1 Cr',
      requirement: requirement.trim() || 'Residential / Commercial',
      linkExpiresAt,
      propertyIds: pickedIds,
    }
    try {
      if (isEdit && onSave) {
        await onSave(client.id, payload)
      } else if (onCreate) {
        await onCreate(payload)
      }
      onClose()
    } catch (error) {
      setPhoneError(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!isEdit || !onDelete) return
    setSubmitting(true)
    try {
      await onDelete(client.id)
      onClose()
    } catch (error) {
      setPhoneError(error.message)
    } finally {
      setSubmitting(false)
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
          aria-label="Client details"
          className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <motion.form
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
          >
            <div className="dialog-title flex items-center justify-between px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20">
                  {isEdit ? <Pencil className="h-4.5 w-4.5" /> : <UserPlus className="h-4.5 w-4.5" />}
                </span>
                <div>
                  <h2 className="text-[18px] font-extrabold leading-tight">
                    {isEdit ? 'Edit Client' : 'New client'}
                  </h2>
                  <p className="text-[11px] text-white/80">
                    {isEdit
                      ? 'Update client details or shortlisted properties.'
                      : 'Choose listings now or add them later.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={onClose}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/20 hover:bg-white/30"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="AddClientModal-1"
                    className="mb-1 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Client Name
                  </label>
                  <input
                    id="AddClientModal-1"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rohan Sharma"
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13.5px] font-semibold outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="AddClientModal-2"
                    className="mb-1 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    WhatsApp Phone <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="AddClientModal-2"
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value)
                      if (phoneError) setPhoneError('')
                    }}
                    placeholder="+91 98260 00000"
                    required
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-[13.5px] font-semibold outline-none focus:bg-white ${
                      phoneError ? 'border-rose-400 bg-rose-50' : 'border-slate-200 bg-slate-50'
                    }`}
                  />
                  {phoneError && <p className="mt-1 text-[11px] font-bold text-rose-600">{phoneError}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="AddClientModal-3"
                    className="mb-1 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Budget
                  </label>
                  <input
                    id="AddClientModal-3"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="₹60L – ₹1 Cr"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13.5px] font-semibold outline-none focus:bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="AddClientModal-4"
                    className="mb-1 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Requirement
                  </label>
                  <input
                    id="AddClientModal-4"
                    value={requirement}
                    onChange={(e) => setRequirement(e.target.value)}
                    placeholder="e.g. 3 BHK · Vijay Nagar"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13.5px] font-semibold outline-none focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="AddClientModal-5"
                  className="mb-1 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                >
                  Link ends on (optional)
                </label>
                <input
                  id="AddClientModal-5"
                  type="date"
                  value={linkExpiresAt}
                  min={officeTime().slice(0, 10)}
                  onChange={(e) => setLinkExpiresAt(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13.5px] font-semibold text-slate-800 outline-none focus:bg-white"
                />
                <p className="mt-1 text-[11px] text-slate-500">Leave empty for no end date.</p>
              </div>

              <div>
                <div className="mb-2 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500">
                  Shortlist Properties ({pickedIds.length} selected)
                </div>
                {properties.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-[12px] text-slate-500">
                    No properties added yet. You can still save the client and attach properties later.
                  </div>
                ) : (
                  <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                    {properties.map((p) => {
                      const checked = pickedIds.includes(p.id)
                      return (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={checked}
                          onClick={() => toggleProp(p.id)}
                          className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                            checked ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white'
                          }`}
                        >
                          {p.photos[0] && <img src={p.photos[0]} alt="" />}
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-bold text-slate-900">{p.title}</div>
                            <div className="truncate text-[11px] text-slate-500">
                              {p.type} · {p.bhk} · {formatINR(p.price)} · {p.locality}
                            </div>
                            {dimensions(p) && <small>{dimensions(p)}</small>}
                            <div></div>
                          </div>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                              checked ? 'text-white' : 'border border-slate-300'
                            }`}
                            style={checked ? { backgroundColor: accent } : undefined}
                          >
                            {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              <div>
                {isEdit &&
                  onDelete &&
                  (confirmDelete ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleDelete}
                        className="cursor-pointer rounded-full bg-rose-600 px-3.5 py-2 text-[12px] font-extrabold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="cursor-pointer rounded-full px-2.5 py-2 text-[12px] font-bold text-slate-500 hover:text-slate-900"
                      >
                        Keep
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-rose-50 px-3.5 py-2 text-[12.5px] font-bold text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-full px-4 py-2 text-[13px] font-bold text-slate-500 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-shimmer cursor-pointer rounded-full px-6 py-2.5 text-[13px] font-extrabold text-white shadow-md disabled:opacity-50"
                  style={{ backgroundColor: accent }}
                >
                  {submitting
                    ? 'Saving...'
                    : isEdit
                      ? 'Save Changes'
                      : pickedIds.length
                        ? 'Add Client & Create Link'
                        : 'Save client'}
                </button>
              </div>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
