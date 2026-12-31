import { dialogFocus } from '../lib/dialog'
import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Upload, Film, Trash2, Plus, Image as ImageIcon } from 'lucide-react'
import {
  AMENITY_OPTIONS,
  BHK_OPTIONS,
  PROPERTY_STATUS_OPTIONS,
  PROPERTY_TYPES,
  formatINR,
} from '../data/seedData'
import { api } from '../lib/api'

export function PropertyModal({
  isOpen,
  mode = 'add',
  property = null,
  defaultCity = 'Indore',
  accent = '#1D4ED8',
  onClose,
  onSave,
  onDelete,
}) {
  const [title, setTitle] = useState('')
  const [type, setType] = useState('Apartment')
  const [priceLakh, setPriceLakh] = useState('85')
  const [bhk, setBhk] = useState('3 BHK')
  const [length, setLength] = useState(property?.lengthFt ?? '')
  const [breadth, setBreadth] = useState(property?.breadthFt ?? '')
  const needsDimensions = mode === 'add' || !!property?.lengthFt || length !== '' || breadth !== ''
  const [sqft, setSqft] = useState('1450')
  const [floor, setFloor] = useState('4th floor')
  const [locality, setLocality] = useState('')
  const [city, setCity] = useState(defaultCity)
  const [status, setStatus] = useState('Available')
  const [amenities, setAmenities] = useState(['Lift', 'Car parking'])
  const [customAmenity, setCustomAmenity] = useState('')
  const [photos, setPhotos] = useState([])
  const [photoError, setPhotoError] = useState('')
  const [uploadingMedia, setUploadingMedia] = useState(false)
  const [processingTour, setProcessingTour] = useState(false)
  const [videoInfo, setVideoInfo] = useState(null) // { url, name }
  const [description, setDescription] = useState('')

  const photoInputRef = useRef(null)
  const videoInputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    if (mode === 'edit' && property) {
      setTitle(property.title || '')
      setType(property.type || 'Apartment')
      setPriceLakh(String(parseFloat(((property.price || 0) / 100000).toFixed(2))))
      setBhk(property.bhk || '3 BHK')
      setLength(property.lengthFt ?? '')
      setBreadth(property.breadthFt ?? '')
      setSqft(String(property.sqft || ''))
      setFloor(property.floor || '')
      setLocality(property.locality || '')
      setCity(property.city || defaultCity)
      setStatus(property.status || 'Available')
      setAmenities(Array.isArray(property.amenities) ? property.amenities : [])
      setPhotos(Array.isArray(property.photos) ? property.photos : [])
      setVideoInfo(
        property.videoUrl ? { url: property.videoUrl, name: property.videoName || 'Property Video' } : null,
      )
      setDescription(property.description || '')
    } else {
      setTitle('')
      setType('Apartment')
      setPriceLakh('75')
      setBhk('3 BHK')
      setLength('')
      setBreadth('')
      setSqft('1450')
      setFloor('4th floor')
      setLocality('')
      setCity(defaultCity)
      setStatus('Available')
      setAmenities(['Lift', 'Car parking', '24×7 security'])
      setPhotos([])
      setVideoInfo(null)
      setDescription('')
    }
    setCustomAmenity('')
    setPhotoError('')
  }, [isOpen, mode, property, defaultCity])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => {
      if (!uploadingMedia && e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose, uploadingMedia])

  const priceInRupees = Math.round((parseFloat(priceLakh) || 0) * 100000)

  const toggleAmenity = (label) => {
    setAmenities((prev) => (prev.includes(label) ? prev.filter((a) => a !== label) : [...prev, label]))
  }

  const handleAddCustomAmenity = () => {
    const val = customAmenity.trim()
    if (!val) return
    if (!amenities.includes(val)) setAmenities((prev) => [...prev, val])
    setCustomAmenity('')
  }

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || [])
    if (!files.length) return
    setPhotoError('')
    setUploadingMedia(true)
    const remaining = Math.max(0, 10 - photos.length)
    try {
      for (const file of files.slice(0, remaining)) {
        try {
          const uploaded = await api.uploadFile(file)
          if (uploaded.mimeType !== 'image/webp') throw Error('Choose an image file.')
          setPhotos((prev) =>
            prev.length < 10 && !prev.includes(uploaded.url) ? [...prev, uploaded.url] : prev,
          )
        } catch (error) {
          setPhotoError(error.message)
        }
      }
    } finally {
      setProcessingTour(false)
      setUploadingMedia(false)
      e.target.value = ''
    }
  }

  const handleVideoUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 52428800) {
      e.target.value = ''
      setPhotoError('Choose a video up to 50 MiB.')
      return
    }
    setPhotoError('')
    setProcessingTour(true)
    setUploadingMedia(true)
    try {
      const uploaded = await api.uploadFile(file)
      if (uploaded.mimeType !== 'video/mp4') throw Error('Choose a video file.')
      setVideoInfo({
        url: uploaded.url,
        name: uploaded.name,
        size: uploaded.size,
        original: uploaded.originalSize,
      })
    } catch (error) {
      setPhotoError(error.message)
    } finally {
      setProcessingTour(false)
      setUploadingMedia(false)
      e.target.value = ''
    }
  }

  const removePhoto = (idx) => {
    setPhotos((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!title.trim() || !locality.trim()) return
    if (photos.length === 0) {
      setPhotoError('Please upload at least 1 photo before saving.')
      return
    }
    setPhotoError('')
    if (uploadingMedia) return
    setUploadingMedia(true)
    try {
      await onSave(
        {
          title: title.trim(),
          type,
          price: priceInRupees,
          bhk,
          ...(needsDimensions ? { lengthFt: Number(length), breadthFt: Number(breadth) } : {}),
          sqft: Number(sqft) || 0,
          floor: floor.trim() || 'Ground floor',
          totalFloors: property?.totalFloors || 10,
          facing: property?.facing || 'East',
          locality: locality.trim(),
          city: city.trim() || defaultCity,
          status,
          tag: status === 'Sold' ? 'Sold' : status === 'Hold' ? 'On Hold' : type,
          styleVariant:
            property?.styleVariant ||
            ['terracotta', 'cobalt', 'sand', 'emerald'][Math.floor(Math.random() * 4)],
          amenities,
          photos,
          description: description.trim(),
        },
        videoInfo,
      )
      onClose()
    } catch (error) {
      setPhotoError(error.message)
    } finally {
      setUploadingMedia(false)
    }
  }

  const scrollBody = useRef(null)
  const [chapter, setChapter] = useState('Details')
  function jump(name) {
    const area = scrollBody.current
    const target = area.querySelector('[data-chapter="' + name + '"]')
    area.scrollTo({ top: target.offsetTop - 18 })
    setChapter(name)
  }
  useEffect(() => {
    if (photoError && scrollBody.current) jump('Photos')
  }, [photoError])
  const allAmenityChips = Array.from(new Set([...AMENITY_OPTIONS, ...amenities]))

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={uploadingMedia ? undefined : onClose}
          ref={dialogFocus}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Property details"
          className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <motion.form
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
          >
            {/* Modal Header */}
            <div className="dialog-title flex items-center justify-between px-5 py-4 text-white sm:px-6">
              <div>
                <h2 className="text-[19px] font-extrabold tracking-[-0.02em]">
                  {mode === 'edit' ? 'Edit Property' : 'New property'}
                </h2>
                <p className="text-[11.5px] text-white/80">Buyers see these details on their shortlist.</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={uploadingMedia ? undefined : onClose}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <nav className="form-jumps" aria-label="Listing sections">
              {['Details', 'Amenities', 'Photos'].map((item) => (
                <button key={item} type="button" onClick={() => jump(item)} aria-pressed={chapter === item}>
                  {item}
                  {item === 'Photos' && photos.length > 0 ? ' (' + photos.length + ')' : ''}
                  {chapter === item && <motion.i layoutId="section-line" />}
                </button>
              ))}
            </nav>
            <div
              ref={scrollBody}
              onScroll={(e) => {
                const node = e.currentTarget
                const current = [...node.querySelectorAll('[data-chapter]')]
                  .filter((item) => item.offsetTop <= node.scrollTop + 45)
                  .at(-1)
                setChapter(
                  node.scrollTop + node.clientHeight >= node.scrollHeight - 2
                    ? 'Photos'
                    : current?.dataset.chapter || 'Details',
                )
              }}
              className="relative flex-1 space-y-5 overflow-y-auto p-5 sm:p-6"
            >
              {/* Property Name */}
              <div data-chapter="Details">
                <label
                  htmlFor="PropertyModal-1"
                  className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.1em] text-slate-500"
                >
                  Property Name
                </label>
                <input
                  id="PropertyModal-1"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. AB Road Shop or Sunshine Heights"
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[14px] font-semibold text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
                />
              </div>

              {/* Row 1: Type, Price (Lakh), BHK, Size */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="PropertyModal-2"
                    className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Type
                  </label>
                  <select
                    id="PropertyModal-2"
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] font-semibold text-slate-900 outline-none focus:bg-white"
                  >
                    {PROPERTY_TYPES.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="PropertyModal-3"
                    className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Price (Lakh)
                  </label>
                  <input
                    id="PropertyModal-3"
                    value={priceLakh}
                    onChange={(e) => setPriceLakh(e.target.value)}
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] font-semibold text-slate-900 outline-none focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="PropertyModal-4"
                    className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    BHK
                  </label>
                  <select
                    id="PropertyModal-4"
                    value={bhk}
                    onChange={(e) => setBhk(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] font-semibold text-slate-900 outline-none focus:bg-white"
                  >
                    {BHK_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="PropertyModal-5"
                    className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Size (sq ft)
                  </label>
                  <input
                    required
                    id="PropertyModal-5"
                    value={sqft}
                    onChange={(e) => setSqft(e.target.value)}
                    type="number"
                    min="1"
                    placeholder="620"
                    className="tabular-nums w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] font-semibold text-slate-900 outline-none focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label>
                  Length (ft)
                  <input
                    className="block mt-2 w-full"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="40"
                    required={needsDimensions}
                    value={length}
                    onChange={(e) => setLength(e.target.value)}
                  />
                </label>
                <label>
                  Breadth (ft)
                  <input
                    className="block mt-2 w-full"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="30"
                    required={needsDimensions}
                    value={breadth}
                    onChange={(e) => setBreadth(e.target.value)}
                  />
                </label>
              </div>
              {Number(length) > 0 && Number(breadth) > 0 && (
                <div className="footprint">
                  Rectangular area ·{' '}
                  {(Number(length) * Number(breadth)).toLocaleString('en-IN', { maximumFractionDigits: 4 })}{' '}
                  sq ft
                  <button
                    type="button"
                    onClick={() => setSqft(String(Math.max(1, Math.round(Number(length) * Number(breadth)))))}
                  >
                    Use rounded area
                  </button>
                </div>
              )}
              {/* Row 2: Floor, Locality, City, Status */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="PropertyModal-6"
                    className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Floor
                  </label>
                  <input
                    id="PropertyModal-6"
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    placeholder="Ground floor"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] font-semibold text-slate-900 outline-none focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="PropertyModal-7"
                    className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Locality
                  </label>
                  <input
                    id="PropertyModal-7"
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    placeholder="AB Road"
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] font-semibold text-slate-900 outline-none focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="PropertyModal-8"
                    className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    City
                  </label>
                  <input
                    id="PropertyModal-8"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Indore"
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] font-semibold text-slate-900 outline-none focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="PropertyModal-9"
                    className="mb-1.5 block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Status
                  </label>
                  <select
                    id="PropertyModal-9"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] font-semibold text-slate-900 outline-none focus:bg-white"
                  >
                    {PROPERTY_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Live Price Preview */}
              <div
                className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] font-bold"
                style={{ backgroundColor: `${accent}14`, color: accent }}
              >
                Price shown to client:{' '}
                <span className="tabular-nums font-extrabold">{formatINR(priceInRupees)}</span>
              </div>

              {/* Amenities */}
              <div data-chapter="Amenities">
                <label className="mb-2 block text-[11px] font-extrabold uppercase tracking-[0.1em] text-slate-500">
                  Amenities
                </label>
                <div className="flex flex-wrap gap-2">
                  {allAmenityChips.map((label) => {
                    const active = amenities.includes(label)
                    return (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleAmenity(label)}
                        className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[12px] font-bold transition-colors duration-150 ${
                          active
                            ? 'border-transparent text-white shadow-xs'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                        style={active ? { backgroundColor: accent } : undefined}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
                <div className="mt-3 flex gap-2">
                  <input
                    value={customAmenity}
                    onChange={(e) => setCustomAmenity(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddCustomAmenity()
                      }
                    }}
                    placeholder="Add a custom amenity..."
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[13px] outline-none focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomAmenity}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-[12.5px] font-bold text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>

              {/* Photo Upload ONLY (Required — no URL paste, no demo photos picker!) */}
              <div data-chapter="Photos">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-slate-600">
                    Photos ({photos.length}/10) <span className="text-rose-600">*</span> — First photo is the
                    cover
                  </label>
                  {photos.length === 0 && (
                    <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-600">
                      Required
                    </span>
                  )}
                </div>

                {photoError && (
                  <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-bold text-rose-700">
                    {photoError}
                  </div>
                )}

                {photos.length > 0 && (
                  <div className="mb-3 grid grid-cols-4 gap-2.5 sm:grid-cols-5">
                    {photos.map((src, idx) => (
                      <div
                        key={src}
                        className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                      >
                        <img
                          src={src}
                          alt={`Property photo ${idx + 1}`}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        {idx > 0 && (
                          <button
                            className="promote"
                            type="button"
                            onClick={() => setPhotos((prev) => [src, ...prev.filter((url) => url !== src)])}
                          >
                            Set cover
                          </button>
                        )}
                        {idx === 0 && (
                          <span className="absolute bottom-1 left-1 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[8.5px] font-bold text-white">
                            Cover
                          </span>
                        )}
                        <button
                          type="button"
                          aria-label="Remove photo"
                          onClick={() => removePhoto(idx)}
                          className="absolute right-1 top-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-rose-600 text-white shadow-md hover:bg-rose-700"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  multiple
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mov"
                  onChange={handleVideoUpload}
                  className="hidden"
                />

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={photos.length >= 10 || uploadingMedia}
                    onClick={() => photoInputRef.current?.click()}
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-3 text-[13px] font-bold transition-colors disabled:opacity-45 ${
                      photoError && photos.length === 0
                        ? 'border-rose-400 bg-rose-50 text-rose-700 hover:bg-rose-100'
                        : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-slate-400 hover:bg-slate-100'
                    }`}
                  >
                    <ImageIcon className="h-4 w-4" style={{ color: accent }} />
                    {uploadingMedia ? 'Uploading...' : 'Upload Photos'}
                  </button>

                  <button
                    type="button"
                    disabled={uploadingMedia}
                    onClick={() => videoInputRef.current?.click()}
                    className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-[13px] font-bold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-100 disabled:opacity-45"
                  >
                    <Film className="h-4 w-4" style={{ color: accent }} />
                    {processingTour ? 'Optimising tour…' : videoInfo ? 'Replace Video' : 'Upload Video Tour'}
                  </button>
                </div>

                <p className="mt-2 text-xs text-slate-600" role="status">
                  {processingTour
                    ? 'Uploading and compressing your tour. Keep this window open.'
                    : videoInfo?.size
                      ? 'Original ' +
                        (videoInfo.original / 1048576).toFixed(2) +
                        ' MiB · Saved MP4 ' +
                        (videoInfo.size / 1048576).toFixed(2) +
                        ' MiB'
                      : 'MP4, MOV or WebM · Up to 3 minutes, 4K and 50 MiB'}
                </p>
                {videoInfo && (
                  <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                    <div className="flex items-center justify-between bg-slate-800 px-3.5 py-2 text-white">
                      <span className="flex min-w-0 items-center gap-2 text-[11.5px] font-bold">
                        <Upload className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span className="truncate">{videoInfo.name}</span>
                      </span>
                      <button
                        type="button"
                        disabled={uploadingMedia}
                        onClick={() => setVideoInfo(null)}
                        className="shrink-0 cursor-pointer rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-rose-700"
                      >
                        Remove
                      </button>
                    </div>
                    <video
                      playsInline
                      src={videoInfo.url}
                      controls
                      preload="metadata"
                      className="max-h-48 w-full bg-black object-contain"
                    />
                  </div>
                )}
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="PropertyModal-10"
                  className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.1em] text-slate-500"
                >
                  Description (shown to client)
                </label>
                <textarea
                  id="PropertyModal-10"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Highlights, neighborhood perks, showroom footfall, facing..."
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-[13.5px] text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
                />
              </div>
            </div>

            {/* Sticky Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={uploadingMedia}
                  className="btn-shimmer cursor-pointer rounded-full px-6 py-2.5 text-[13.5px] font-extrabold text-white shadow-md"
                  style={{ backgroundColor: accent }}
                >
                  Save Property
                </button>
                {mode === 'edit' && property && (
                  <button
                    type="button"
                    disabled={uploadingMedia}
                    onClick={async () => {
                      if (!confirm('Delete this property and its visits from all buyer links?')) return
                      try {
                        await onDelete(property.id)
                        onClose()
                      } catch (error) {
                        setPhotoError(error.message)
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-rose-50 px-4 py-2.5 text-[13px] font-bold text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={uploadingMedia ? undefined : onClose}
                className="cursor-pointer rounded-full px-4 py-2 text-[13px] font-bold text-slate-500 hover:text-slate-900"
              >
                Cancel
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
