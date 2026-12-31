import { usePage } from './Paging'
import { Database } from 'lucide-react'
const Storage = React.lazy(() => import('./Storage'))
import { Workspace, Heading, Stats, Initials, Finder, Tabs, Empty } from './TopBar'
import { dialogFocus } from '../lib/dialog'
import { whatsappNumber } from '../lib/phone'
import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Building2,
  Check,
  Copy,
  ChevronDown,
  Link2,
  LogOut,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import { useNeev } from '../context/NeevContext'

const MODULE_META = [
  { key: 'calendar', label: 'Site Visit Calendar' },
  { key: 'whatsapp', label: 'WhatsApp Reminders' },
]

const UNIFORM_ACCENT = '#175343'

export function SuperAdminView() {
  const {
    authUser,
    agencies,

    toggleAgencyModule,
    updateAgency,
    createAgency,
    editAgency,
    deleteAgency,
    updateAdminCredentials,

    logout,
    notify,
  } = useNeev()

  const [showOnboard, setShowOnboard] = useState(false)
  const [editing, setEditing] = useState(null)
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [ownerPassword, setOwnerPassword] = useState('')
  const [phone, setPhone] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [modules, setModules] = useState({ calendar: true, whatsapp: true })

  // Newly created office login credentials popup
  const [createdCreds, setCreatedCreds] = useState(null)
  const [copiedCreds, setCopiedCreds] = useState(false)

  // Admin Settings modal (change Super Admin email & password)
  const [showSettings, setShowSettings] = useState(false)
  const [adminEmail, setAdminEmail] = useState(authUser?.email || '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [settingsError, setSettingsError] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setShowOnboard(false)
        setCreatedCreds(null)
        setShowSettings(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const openSettings = () => {
    setAdminEmail(authUser?.email || '')
    setCurrentPassword('')
    setNewPassword('')
    setSettingsError('')
    setShowSettings(true)
  }

  const handleSaveSettings = async (e) => {
    e.preventDefault()
    setSettingsError('')
    if (!currentPassword) {
      setSettingsError('Please enter your current password.')
      return
    }
    if (!adminEmail.trim() || !adminEmail.includes('@')) {
      setSettingsError('Please enter a valid admin email.')
      return
    }
    if (newPassword && newPassword.trim().length < 12) {
      setSettingsError('New password must be at least 12 characters.')
      return
    }
    setSavingSettings(true)
    try {
      await updateAdminCredentials({
        currentPassword,
        newEmail: adminEmail.trim().toLowerCase(),
        newPassword: newPassword || undefined,
      })
      setShowSettings(false)
    } catch (err) {
      setSettingsError(err.message || 'Could not update credentials.')
    } finally {
      setSavingSettings(false)
    }
  }

  const handleOnboard = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!name.trim() || !city.trim() || !ownerName.trim() || !ownerEmail.trim() || (!editing && !ownerPassword)) {
      setFormError('Please fill in all required fields.')
      return
    }
    if (phone.replace(/\D/g, '').length < 10) {
      setFormError('Please enter a valid 10-digit phone number.')
      return
    }
    if ((!editing || ownerPassword) && ownerPassword.trim().length < 12) {
      setFormError('Login password must be at least 12 characters.')
      return
    }

    setSubmitting(true)
    try {
      if (editing) {
        await editAgency(editing.id, {
          name: name.trim(), city: city.trim(), ownerName: ownerName.trim(),
          ownerEmail: ownerEmail.trim().toLowerCase(), phone: phone.trim(), modules,
          ...(ownerPassword ? { ownerPassword } : {}),
        })
        setShowOnboard(false)
        setEditing(null)
        setOwnerPassword('')
        return
      }
      const created = await createAgency({
        name: name.trim(),
        city: city.trim(),
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim().toLowerCase(),
        ownerPassword,
        phone: phone.trim(),
        accent: UNIFORM_ACCENT,
        plan: 'Standard',
        modules,
      })
      setShowOnboard(false)
      setCreatedCreds({
        officeName: created.name,
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        email: ownerEmail.trim().toLowerCase(),

        loginUrl: window.location.hostname.startsWith('admin.')
          ? `${window.location.protocol}//${window.location.host.replace(/^admin\./, '')}`
          : window.location.origin,
      })
      setName('')
      setCity('')
      setOwnerName('')
      setOwnerEmail('')
      setOwnerPassword('')
      setPhone('')
    } catch (err) {
      setFormError(err.message || 'Could not register office.')
    } finally {
      setSubmitting(false)
    }
  }

  const credsMessage = createdCreds
    ? `Hello ${createdCreds.ownerName}, your ${createdCreds.officeName} workspace is ready!\n\nLogin URL: ${createdCreds.loginUrl}\nEmail: ${createdCreds.email}\nYour password will be provided separately.`
    : ''

  const copyCreds = async () => {
    try {
      await navigator.clipboard.writeText(credsMessage)
      setCopiedCreds(true)
      notify('Login details copied!', 'success')
      setTimeout(() => setCopiedCreds(false), 2400)
    } catch {
      notify('Could not copy automatically', 'danger')
    }
  }

  const [query, search] = useState('')
  const [filter, change] = useState('all')
  const [expanded, expand] = useState(null)
  const [working, work] = useState(false)
  const shown = agencies.filter(
    (a) =>
      (filter === 'all' || filter === a.status) &&
      [a.name, a.ownerName, a.ownerEmail, a.city, a.phone]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const [storage, showStorage] = useState(false)
  const [page, pager] = usePage(shown, JSON.stringify([query, filter]))
  const items = [
    { id: 'storage', label: 'Media storage', icon: Database },
    { id: 'offices', label: 'Offices', group: 'Platform', icon: Building2 },
    { id: 'register', label: 'Register office', icon: Plus },
    { id: 'settings', label: 'Admin settings', icon: Settings },
  ]
  const register = () => {
    setEditing(null)
    setName('')
    setCity('')
    setOwnerName('')
    setPhone('')
    setOwnerEmail('')
    setModules({ calendar: true, whatsapp: true })
    setFormError('')
    setOwnerPassword('')
    setShowOnboard(true)
  }
  const openEdit = (a) => {
    setEditing(a)
    setName(a.name)
    setCity(a.city)
    setOwnerName(a.ownerName)
    setOwnerEmail(a.ownerEmail || '')
    setPhone(a.phone)
    setOwnerPassword('')
    setModules(a.modules)
    setFormError('')
    setShowOnboard(true)
  }
  const removeOffice = (a) => {
    const confirmation = window.prompt(
      `Permanently delete "${a.name}"? This removes its login, properties, buyers, links, visits and media. This cannot be undone. Type the exact office name to confirm:`
    )
    if (confirmation === null) return
    if (confirmation !== a.name) return notify('Office name does not match. Nothing was deleted.', 'danger')
    run(async () => {
      try {
        await deleteAgency(a.id, confirmation)
        expand(null)
      } catch (e) {
        notify(e.message, 'danger')
      }
    })
  }
  async function run(operation) {
    if (working) return
    work(true)
    try {
      await operation()
    } finally {
      work(false)
    }
  }
  return (
    <div>
      <Workspace
        admin
        items={items}
        active={storage ? 'storage' : 'offices'}
        onSelect={(id) => {
          if (id === 'storage' || id === 'offices') showStorage(id === 'storage')
          if (id === 'settings') openSettings()
          else if (id === 'register') register()
          else {
            search('')
            change('all')
          }
        }}
      >
        {storage ? (
          <React.Suspense fallback="Loading storage…">
            <Storage />
          </React.Suspense>
        ) : (
          <>
            <Heading title="Office directory" description="Manage dealer access and services.">
              <button className="action" onClick={register}>
                <Plus />
                Register New Office
              </button>
            </Heading>
            <Stats
              items={[
                [
                  'Active offices',
                  agencies.filter((a) => a.status === 'active').length,
                  Building2,
                  () => change('active'),
                ],
                [
                  'Paused',
                  agencies.filter((a) => a.status === 'paused').length,
                  ShieldCheck,
                  () => change('paused'),
                ],
                ['Properties', agencies.reduce((n, a) => n + a.propertyCount, 0), MapPin],
                ['Buyer links', agencies.reduce((n, a) => n + a.clientCount, 0), Link2],
              ]}
            />
            <div className="toolbar">
              <Finder value={query} set={search} placeholder="Search offices, owners or cities" />
              <Tabs
                value={filter}
                set={change}
                options={[
                  ['all', 'All'],
                  ['active', 'Active'],
                  ['paused', 'Paused'],
                ]}
              />
            </div>
            {pager}
            <div className="directory offices">
              {!shown.length ? (
                <Empty>
                  {agencies.length
                    ? 'No matching offices.'
                    : 'Register your first office to issue its login.'}
                </Empty>
              ) : (
                <>
                  <div className="office-row columns">
                    <span>Office</span>
                    <span>Owner</span>
                    <span>Portfolio</span>
                    <span>Access</span>
                    <span />
                  </div>
                  {page.map((a, i) => {
                    const open = a.id === expanded,
                      enabled = a.status === 'active'
                    return (
                      <motion.article
                        key={a.id}
                        layout="position"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(i, 8) * 0.04 }}
                      >
                        <button
                          className="office-row"
                          onClick={() => expand(open ? null : a.id)}
                          aria-expanded={open}
                        >
                          <span className="person">
                            <Initials name={a.name} />
                            <span>
                              <b>{a.name}</b>
                              <small>{a.city}</small>
                            </span>
                          </span>
                          <span>
                            <b>{a.ownerName}</b>
                            <small>{a.ownerEmail}</small>
                          </span>
                          <span>
                            <b>{a.propertyCount} properties</b>
                            <small>{a.clientCount} buyer links</small>
                          </span>
                          <span>
                            <span className={'state ' + a.status}>{a.status}</span>
                          </span>
                          <ChevronDown size={18} />
                        </button>
                        <AnimatePresence>
                          {open && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="disclosure"
                            >
                              <div>
                                <div>
                                  <small>Owner phone</small>
                                  <a href={'tel:' + a.phone}>{a.phone}</a>
                                </div>
                                {MODULE_META.map((m) => (
                                  <button
                                    className="switch"
                                    key={m.key}
                                    disabled={working}
                                    aria-pressed={!!a.modules[m.key]}
                                    onClick={() => run(() => toggleAgencyModule(a.id, m.key))}
                                  >
                                    {m.label}
                                    <i />
                                  </button>
                                ))}
                                <button
                                  className="secondary"
                                  disabled={working}
                                  onClick={() => {
                                    if (
                                      !enabled ||
                                      confirm('Pause ' + a.name + ' and suspend its buyer links?')
                                    )
                                      run(() => updateAgency(a.id, { status: enabled ? 'paused' : 'active' }))
                                  }}
                                >
                                  {enabled ? 'Pause Office Access' : 'Activate Office'}
                                </button>
                                <button className="secondary" disabled={working} onClick={() => openEdit(a)}>Edit Office</button>
                                <button className="secondary text-rose-700" disabled={working} onClick={() => removeOffice(a)}>Delete Office</button>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.article>
                    )
                  })}
                </>
              )}
            </div>
          </>
        )}
      </Workspace>
      {/* REGISTER NEW OFFICE MODAL */}
      <AnimatePresence>
        {showOnboard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowOnboard(false)}
            ref={dialogFocus}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={editing ? "Edit office" : "New office"}
            className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center"
          >
            <motion.form
              initial={{ scale: 0.94, y: 18 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: 18 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleOnboard}
              className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 text-slate-900 shadow-2xl"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-emerald-600">
                    Office access
                  </span>
                  <h2 className="mt-1 text-[21px] font-extrabold text-slate-900">{editing ? "Edit office" : "New office"}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOnboard(false)}
                  className="cursor-pointer rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {formError && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-bold text-rose-700">
                  {formError}
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Office Name * (e.g. Sharma Properties)"
                  required
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13px] font-semibold outline-none focus:border-emerald-500 focus:bg-white"
                />
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City * (e.g. Jaipur)"
                  required
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13px] font-semibold outline-none focus:border-emerald-500 focus:bg-white"
                />
                <input
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Owner Full Name *"
                  required
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13px] font-semibold outline-none focus:border-emerald-500 focus:bg-white"
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="WhatsApp Phone * (10 digits)"
                  required
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13px] font-semibold outline-none focus:border-emerald-500 focus:bg-white"
                />
                <input
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="Dealer Login Email *"
                  required
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13px] font-semibold outline-none focus:border-emerald-500 focus:bg-white"
                />
                <input
                  type="password"
                  autoComplete="new-password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder={editing ? "New password (optional, min 12 chars)" : "Dealer Login Password * (min 12 chars)"}
                  required={!editing}
                  minLength={12}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13px] font-semibold outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {MODULE_META.map((m) => {
                  const on = modules[m.key]
                  return (
                    <button
                      key={m.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setModules((prev) => ({ ...prev, [m.key]: !prev[m.key] }))}
                      className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-[12px] font-bold ${
                        on
                          ? 'border-emerald-200 bg-emerald-50/50 text-slate-900'
                          : 'border-slate-100 text-slate-400'
                      }`}
                    >
                      <span>{m.label}</span>
                      <span
                        className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                          on ? 'justify-end bg-emerald-600' : 'justify-start bg-slate-300'
                        }`}
                      >
                        <span className="block h-5 w-5 rounded-full bg-white shadow-sm" />
                      </span>
                    </button>
                  )
                })}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-shimmer mt-5 min-h-[48px] w-full cursor-pointer rounded-2xl bg-emerald-600 text-[13.5px] font-extrabold text-white shadow-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? 'Saving office...' : editing ? 'Save Changes' : 'Register Office & Create Login'}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ADMIN LOGIN SETTINGS MODAL (Change Admin Email ID & Password) */}
      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowSettings(false)}
            ref={dialogFocus}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Account settings"
            className="fixed inset-0 z-[92] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          >
            <motion.form
              initial={{ scale: 0.94, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveSettings}
              className="w-full max-w-md overflow-hidden rounded-3xl bg-white text-slate-900 shadow-2xl"
            >
              <div className="dialog-title flex items-center justify-between bg-emerald-600 px-6 py-5 text-white">
                <div>
                  <h2 className="text-[19px] font-extrabold">Account settings</h2>
                  <p className="text-[12px] text-emerald-100">Update your sign-in email or password.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/20 hover:bg-white/30"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 p-6">
                {settingsError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-bold text-rose-700">
                    {settingsError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="SuperAdminView-1"
                    className="mb-1 block text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500"
                  >
                    Admin Email (ID)
                  </label>
                  <input
                    id="SuperAdminView-1"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13.5px] font-semibold outline-none focus:border-emerald-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="SuperAdminView-2"
                    className="mb-1 block text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500"
                  >
                    New Password (optional)
                  </label>
                  <input
                    id="SuperAdminView-2"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Leave blank to keep current password"
                    minLength={12}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13.5px] font-semibold outline-none focus:border-emerald-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="SuperAdminView-3"
                    className="mb-1 block text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500"
                  >
                    Current Password <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="SuperAdminView-3"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password to confirm"
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[13.5px] font-semibold outline-none focus:border-emerald-500 focus:bg-white"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowSettings(false)}
                    className="cursor-pointer rounded-xl px-4 py-2.5 text-[13px] font-bold text-slate-500 hover:text-slate-900"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="cursor-pointer rounded-xl bg-emerald-600 px-5 py-2.5 text-[13px] font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {savingSettings ? 'Saving...' : 'Save Credentials'}
                  </button>
                </div>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LOGIN CREDENTIALS READY POPUP */}
      <AnimatePresence>
        {createdCreds && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCreatedCreds(null)}
            ref={dialogFocus}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Office created"
            className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-3xl bg-white text-slate-900 shadow-2xl"
            >
              <div className="bg-emerald-600 px-6 py-5 text-white">
                <h2 className="text-[20px] font-extrabold">Office Login Ready!</h2>
                <p className="mt-0.5 text-[12.5px] text-white/90">
                  Send the password separately to {createdCreds.ownerName} ({createdCreds.officeName}).
                </p>
              </div>
              <div className="space-y-4 p-6">
                <pre className="whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-50 p-4 font-sans text-[12.5px] font-semibold leading-relaxed text-slate-800">
                  {credsMessage}
                </pre>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={copyCreds}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-3 text-[13px] font-extrabold text-white ${
                      copiedCreds ? 'bg-emerald-600' : 'bg-slate-900 hover:bg-slate-800'
                    }`}
                  >
                    {copiedCreds ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copiedCreds ? 'Copied' : 'Copy Details'}
                  </button>
                  <a
                    href={`https://wa.me/${whatsappNumber(createdCreds.phone)}?text=${encodeURIComponent(credsMessage)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-[13px] font-extrabold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => setCreatedCreds(null)}
                  className="w-full cursor-pointer rounded-xl py-2 text-[12.5px] font-bold text-slate-500 hover:text-slate-900"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
