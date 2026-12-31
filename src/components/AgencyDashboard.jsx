import { usePage } from './Paging'
import { dimensions } from '../lib/dimensions'
import { Workspace, Heading, Stats, Initials, Finder, Tabs, Empty } from './TopBar'
import { officeTime } from '../lib/time'
import { whatsappNumber } from '../lib/phone'
import React, { Suspense, lazy, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  Mail,
  List,
  LayoutGrid,
  Link2,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Smartphone,
  Users,
  X,
} from 'lucide-react'
import { useNeev } from '../context/NeevContext'
import { formatINR } from '../data/seedData'
import { PropertyArt } from './PropertyArt'
import { SiteVisitCalendar, WhatsAppReminders } from './AgencyModules'

const PropertyModal = lazy(() => import('./PropertyModal').then((m) => ({ default: m.PropertyModal })))
const AddClientModal = lazy(() => import('./AddClientModal').then((m) => ({ default: m.AddClientModal })))
const LinkReadyModal = lazy(() => import('./LinkReadyModal').then((m) => ({ default: m.LinkReadyModal })))

function classifyClient(client, t) {
  const sent = client.propertyIds.length
  const entries = Object.values(client.responses || {})
  const liked = entries.filter((e) => e.status === 'liked')
  const rejected = entries.filter((e) => e.status === 'rejected')
  const hasVisit = liked.some((e) => Boolean(e.visitSlot))
  const pending = Math.max(0, sent - liked.length - rejected.length)

  if (hasVisit) {
    return {
      score: 100 + liked.length * 10,
      tone: 'hot',
      likedCount: liked.length,
      rejectedCount: rejected.length,
      pendingCount: pending,
      summary: `${liked.length} liked · visit booked`,
    }
  }
  if (liked.length > 0) {
    return {
      score: 70 + liked.length * 10,
      tone: 'warm',
      likedCount: liked.length,
      rejectedCount: rejected.length,
      pendingCount: pending,
      summary: `${liked.length} liked`,
    }
  }
  if (sent > 0 && rejected.length === sent) {
    return {
      score: 25,
      tone: 'rejected',
      likedCount: 0,
      rejectedCount: rejected.length,
      pendingCount: 0,
      summary: t.allRejected,
    }
  }
  if (!client.openedAt) {
    return {
      score: 15,
      tone: 'unopened',
      likedCount: 0,
      rejectedCount: rejected.length,
      pendingCount: pending,
      summary: t.notOpened,
    }
  }
  return {
    score: 35,
    tone: 'viewed',
    likedCount: 0,
    rejectedCount: rejected.length,
    pendingCount: pending,
    summary: t.viewedOnly,
  }
}

function Listing({ p, index = 0, pick, selected, edit, feedback }) {
  const [pos, move] = useState(0)
  const media = [...p.photos, ...(p.videoUrl ? [p.videoUrl] : [])]
  const at = pos % Math.max(media.length, 1)
  const slide = (n) => move((at + n + media.length) % media.length)
  return (
    <motion.article
      layout="position"
      className={'listing ' + (pick && selected ? 'chosen' : '')}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 6) * 0.04, duration: 0.32 }}
    >
      <div className="listing-photo">
        <AnimatePresence initial={false}>
          <motion.div
            className="frame"
            key={at}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {!media.length ? (
              <PropertyArt property={p} slide={0} accent="#195747" />
            ) : media[at] === p.videoUrl ? (
              <video playsInline src={p.videoUrl} controls preload="none" poster={p.photos[0]} />
            ) : (
              <img loading="lazy" src={media[at]} alt={p.title} />
            )}
          </motion.div>
        </AnimatePresence>
        <span className={'state ' + p.status}>{p.status}</span>
        {media.length > 1 && (
          <>
            <button className="slide prev" aria-label="Previous photo" onClick={() => slide(-1)}>
              <ChevronLeft />
            </button>
            <button className="slide next" aria-label="Next photo" onClick={() => slide(1)}>
              <ChevronRight />
            </button>
            <small>
              {at + 1} / {media.length}
            </small>
          </>
        )}
      </div>
      <div className="listing-body">
        <div>
          <b>{formatINR(p.price)}</b>
          <small>{p.type}</small>
        </div>
        <h3>{p.title}</h3>
        <p>
          <MapPin size={14} />
          {p.locality}, {p.city}
        </p>
        <footer>
          <span>
            {p.bhk === 'N/A' ? p.floor : p.bhk} · {p.sqft.toLocaleString('en-IN')} sq ft
            {dimensions(p) && <small>{dimensions(p)}</small>}
          </span>
          {pick ? (
            <button className={selected ? 'action' : 'secondary'} aria-pressed={selected} onClick={pick}>
              {selected ? <Check /> : <Plus />}
              {selected ? 'Added' : 'Select'}
            </button>
          ) : edit ? (
            <button className="mini" title="Edit property" aria-label={'Edit ' + p.title} onClick={edit}>
              <Pencil />
            </button>
          ) : null}
        </footer>
        {feedback && (
          <div className="response">
            <span className={'state ' + feedback.status}>{feedback.status}</span>
            <p>{[feedback.visitSlot, feedback.reason, feedback.note].filter(Boolean).join(' · ')}</p>
          </div>
        )}
      </div>
    </motion.article>
  )
}
export function AgencyDashboard() {
  const {
    activeAgency,
    agencyTab,
    setAgencyTab,
    agencyProperties,
    agencyVisits,
    backendConnected,
    agencyClients,
    activeClientId,

    openClientDetails,
    openBuyerLink,
    addProperty,
    updateProperty,
    deleteProperty,
    createClientWithLink,
    rotateLink,
    updateClient,
    deleteClient,
    logWhatsApp,
    notify,
    t,
  } = useNeev()

  const tab =
    ['calendar', 'whatsapp'].includes(agencyTab) && !activeAgency.modules[agencyTab]
      ? 'clients'
      : agencyTab || 'clients'
  const setTab = setAgencyTab

  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('All')
  const [clientFilter, setClientFilter] = useState('all')

  // Search states
  const [clientSearch, setClientSearch] = useState('')
  const [propertySearch, setPropertySearch] = useState('')
  const [followupSearch, setFollowupSearch] = useState('')

  // Popups
  const [propModalState, setPropModalState] = useState({ open: false, mode: 'add', property: null })
  const [clientModalState, setClientModalState] = useState({ open: false, mode: 'add', client: null })
  const [linkReadyClient, setLinkReadyClient] = useState(null)

  // Send Link Builder state
  const [newClientName, setNewClientName] = useState('')
  const [newClientPhone, setNewClientPhone] = useState('')
  const [linkPhoneError, setLinkPhoneError] = useState('')
  const [newClientBudget, setNewClientBudget] = useState('₹60L – ₹95L')
  const [newClientExpiresAt, setNewClientExpiresAt] = useState('')
  const [pickedPropIds, setPickedPropIds] = useState([])

  const activeClient = useMemo(
    () => agencyClients.find((c) => c.id === activeClientId) || agencyClients[0],
    [agencyClients, activeClientId],
  )

  const clientProps = useMemo(() => {
    if (!activeClient) return []
    return activeClient.propertyIds.map((id) => agencyProperties.find((p) => p.id === id)).filter(Boolean)
  }, [activeClient, agencyProperties])

  const liveCounts = useMemo(() => {
    let liked = 0
    let rejected = 0
    clientProps.forEach((p) => {
      const r = activeClient?.responses?.[p.id]
      if (r?.status === 'liked') liked++
      else if (r?.status === 'rejected') rejected++
    })
    return {
      liked,
      rejected,
      pending: Math.max(0, clientProps.length - liked - rejected),
    }
  }, [clientProps, activeClient])

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase()
    return agencyClients
      .map((c) => ({ client: c, meta: classifyClient(c, t) }))
      .filter(({ client, meta }) => {
        if (clientFilter === 'hot' && meta.tone !== 'hot') return false
        if (clientFilter === 'liked' && meta.likedCount === 0) return false
        if (clientFilter === 'unopened' && meta.tone !== 'unopened') return false
        if (!q) return true
        return (
          client.name.toLowerCase().includes(q) ||
          client.phone.toLowerCase().includes(q) ||
          (/^[+\d ()-]+$/.test(q) && client.phone.replace(/\D/g, '').includes(q.replace(/\D/g, ''))) ||
          (client.budget || '').toLowerCase().includes(q) ||
          (client.requirement || '').toLowerCase().includes(q)
        )
      })
      .sort((a, b) => b.meta.score - a.meta.score)
  }, [agencyClients, clientSearch, clientFilter, t])

  const rankedFollowUps = useMemo(() => {
    const q = followupSearch.trim().toLowerCase()
    return [...agencyClients]
      .map((c) => ({ client: c, meta: classifyClient(c, t) }))
      .filter(({ client, meta }) => {
        if (!q) return true
        return (
          client.name.toLowerCase().includes(q) ||
          client.phone.toLowerCase().includes(q) ||
          (/^[+\d ()-]+$/.test(q) && client.phone.replace(/\D/g, '').includes(q.replace(/\D/g, ''))) ||
          meta.summary.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => b.meta.score - a.meta.score)
  }, [agencyClients, followupSearch, t])

  const addonNav = [
    { id: 'calendar', label: 'Site Visits', icon: Calendar, enabled: activeAgency.modules?.calendar },
    { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle, enabled: activeAgency.modules?.whatsapp },
  ].filter((i) => i.enabled)

  const getShareUrl = (token) => `${window.location.origin}${window.location.pathname}?share=${token}`

  const getWaHref = (client) => {
    const msg = `Hello ${client.name}, ${activeAgency.name} has picked ${client.propertyIds.length} properties for you. View photos and tap Like or Not Interested here: ${getShareUrl(client.shareToken)}`
    return `https://wa.me/${whatsappNumber(client.phone)}?text=${encodeURIComponent(msg)}`
  }

  const copyShareUrl = async () => {
    if (!activeClient) return
    try {
      await navigator.clipboard.writeText(getShareUrl(activeClient.shareToken))
      notify('Share link copied to clipboard!', 'success')
    } catch {
      window.prompt('Copy this buyer link', getShareUrl(activeClient.shareToken))
    }
  }

  const handleSaveProperty = async (data, videoInfo) => {
    if (propModalState.mode === 'edit' && propModalState.property) {
      await updateProperty(propModalState.property.id, data, videoInfo)
    } else {
      await addProperty(data, videoInfo)
    }
  }

  const handleCreateClientFromModal = async (payload) => {
    const created = await createClientWithLink(payload)
    if (created.propertyIds.length) setLinkReadyClient(created)
  }

  const [creating, setCreating] = useState(false)
  const handleCreateLink = async (e) => {
    e.preventDefault()
    if (!newClientName.trim() || pickedPropIds.length === 0) return
    if (newClientPhone.replace(/\D/g, '').length < 10) {
      setLinkPhoneError('Please enter a valid 10-digit phone number.')
      return
    }
    setLinkPhoneError('')
    const validIds = pickedPropIds.filter((id) => agencyProperties.some((p) => p.id === id))
    if (!validIds.length) return setLinkPhoneError('Choose at least one available property.')
    if (creating) return
    setCreating(true)
    try {
      await handleCreateClientFromModal({
        name: newClientName.trim(),
        phone: newClientPhone.trim(),
        budget: newClientBudget,
        linkExpiresAt: newClientExpiresAt,
        requirement: `${validIds.length} shortlisted properties`,
        propertyIds: validIds,
      })
    } catch (error) {
      setLinkPhoneError(error.message)
      return
    } finally {
      setCreating(false)
    }
    setPickedPropIds([])
    setNewClientName('')
    setNewClientPhone('')
    setNewClientExpiresAt('')
  }

  const togglePicked = (propId) => {
    setPickedPropIds((prev) =>
      prev.includes(propId) ? prev.filter((id) => id !== propId) : [...prev, propId],
    )
  }

  const propertyFilterTabs = useMemo(() => {
    const types = Array.from(new Set(agencyProperties.map((p) => p.type)))
    return ['All', ...types]
  }, [agencyProperties])

  const filteredProps = useMemo(() => {
    const q = propertySearch.trim().toLowerCase()
    return agencyProperties.filter((p) => {
      if (typeFilter !== 'All' && p.type !== typeFilter) return false
      if (!q) return true
      return (
        p.title.toLowerCase().includes(q) ||
        p.locality.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.type.toLowerCase().includes(q) ||
        (p.bhk || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (Array.isArray(p.amenities) && p.amenities.some((a) => a.toLowerCase().includes(q)))
      )
    })
  }, [agencyProperties, typeFilter, propertySearch])

  const [layout, changeLayout] = useState('rows')
  const [sort, sortBy] = useState('priority')
  const [inventoryStatus, filterStatus] = useState('All')
  const isDetail = tab === 'client-detail' && activeClient
  const screen = tab === 'client-detail' && !isDetail ? 'clients' : tab
  const inventory = filteredProps.filter((p) => inventoryStatus === 'All' || p.status === inventoryStatus)
  const clients =
    sort === 'name'
      ? [...filteredClients].sort((a, b) => a.client.name.localeCompare(b.client.name))
      : filteredClients
  const follow = screen === 'followup'
  const directory = follow ? rankedFollowUps : clients
  const edit = (c) => setClientModalState({ open: true, mode: c ? 'edit' : 'add', client: c })
  const listing = (p) => setPropModalState({ open: true, mode: p ? 'edit' : 'add', property: p })
  const actions = (c) => (
    <div className="tools">
      <a className="secondary" href={'tel:' + c.phone.replace(/\s/g, '')}>
        <Phone />
        Call
      </a>
      <a
        className="secondary"
        href={getWaHref(c)}
        target="_blank"
        rel="noreferrer"
        onClick={() =>
          logWhatsApp({
            clientName: c.name,
            type: 'Follow-up',
            message: decodeURIComponent(getWaHref(c).split('?text=')[1]),
          })
        }
      >
        <MessageCircle />
        WhatsApp
      </a>
    </div>
  )
  const [buyers, buyerPager] = usePage(
    directory,
    JSON.stringify([screen, clientFilter, clientSearch, followupSearch, sort]),
  )
  const [listings, listingPager] = usePage(
    inventory,
    JSON.stringify([screen, typeFilter, inventoryStatus, propertySearch]),
  )
  const selection = agencyProperties.filter((p) => pickedPropIds.includes(p.id))
  const visibleProps = clientProps.filter(
    (p) => statusFilter === 'all' || (activeClient.responses[p.id]?.status || 'pending') === statusFilter,
  )
  const nav = [
    { id: 'clients', icon: Users, label: 'Clients', group: 'Workspace' },
    { id: 'properties', icon: Building2, label: 'Properties' },
    { id: 'followup', icon: Phone, label: 'Follow-ups' },
    { id: 'send', icon: Link2, label: 'Share listings', group: 'Engagement' },
    ...addonNav,
  ]
  return (
    <div>
      <Workspace
        items={nav}
        active={isDetail ? 'clients' : screen}
        onSelect={(id) => {
          setTab(id)
          setClientFilter('all')
          setStatusFilter('all')
        }}
      >
        {!backendConnected && (
          <p className="failure" role="alert">
            Connection lost. <button onClick={() => location.reload()}>Reload</button>
          </p>
        )}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={screen}
            initial={{ opacity: 0, y: 9 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
          >
            {(screen === 'clients' || follow) && (
              <>
                <Heading
                  title={follow ? 'Follow-ups' : 'Clients'}
                  description={
                    follow
                      ? 'Buyers with booked visits and favourites appear first.'
                      : 'Manage your buyers and track their shortlists.'
                  }
                >
                  <button className="action" onClick={() => edit(null)}>
                    <Plus />
                    Add Client
                  </button>
                </Heading>
                {!follow && (
                  <Stats
                    items={[
                      ['Total clients', agencyClients.length, Users, () => setClientFilter('all')],
                      [
                        'Interested',
                        agencyClients.filter((c) => classifyClient(c, t).likedCount).length,
                        Heart,
                        () => setClientFilter('liked'),
                      ],
                      [
                        'Visits booked',
                        agencyVisits.filter((v) => v.status === 'confirmed').length,
                        Calendar,
                        () => (activeAgency.modules.calendar ? setTab('calendar') : setClientFilter('hot')),
                      ],
                      [
                        'Unopened',
                        agencyClients.filter((c) => !c.openedAt).length,
                        Mail,
                        () => setClientFilter('unopened'),
                      ],
                    ]}
                  />
                )}
                <div className="toolbar">
                  <Finder
                    value={follow ? followupSearch : clientSearch}
                    set={follow ? setFollowupSearch : setClientSearch}
                    placeholder="Search name or phone"
                  />
                  {!follow && (
                    <>
                      <select
                        aria-label="Buyer activity"
                        value={clientFilter}
                        onChange={(e) => setClientFilter(e.target.value)}
                      >
                        <option value="all">All activity</option>
                        <option value="liked">Interested</option>
                        <option value="hot">Visit booked</option>
                        <option value="unopened">Unopened</option>
                      </select>
                      <select aria-label="Sort clients" value={sort} onChange={(e) => sortBy(e.target.value)}>
                        <option value="priority">Priority first</option>
                        <option value="name">Name A–Z</option>
                      </select>
                      <Tabs
                        options={[
                          ['rows', <List aria-label="List view" />],
                          ['cards', <LayoutGrid aria-label="Grid view" />],
                        ]}
                        value={layout}
                        set={changeLayout}
                      />
                    </>
                  )}
                </div>
                {buyerPager}
                {directory.length === 0 ? (
                  <Empty>
                    {agencyClients.length
                      ? 'No buyers match this search.'
                      : 'Add your first client to start a shortlist.'}
                  </Empty>
                ) : (
                  <div className={'directory ' + (follow ? 'calls' : layout)}>
                    {!follow && layout === 'rows' && (
                      <div className="buyer-row columns">
                        <span>Client</span>
                        <span>Requirement</span>
                        <span>Shortlist</span>
                        <span>Activity</span>
                        <span />
                      </div>
                    )}
                    {buyers.map(({ client: c, meta: m }, i) => {
                      const expired = c.linkExpiresAt && c.linkExpiresAt < officeTime().slice(0, 10)
                      const state = expired ? 'expired' : !c.propertyIds.length ? 'empty' : m.tone
                      const open = () => {
                        setStatusFilter('all')
                        openClientDetails(c.id)
                      }
                      return (
                        <motion.article
                          layout="position"
                          key={c.id}
                          className="buyer-row"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.24, delay: Math.min(i, 8) * 0.036 }}
                        >
                          {follow && <span className="rank">{String(i + 1).padStart(2, '0')}</span>}
                          <button className="person" onClick={open}>
                            <Initials name={c.name} />
                            <span>
                              <b>{c.name}</b>
                              <small>{c.phone}</small>
                            </span>
                          </button>
                          {follow ? (
                            <div className="reason">
                              <b>{m.summary}</b>
                              <small>{c.requirement}</small>
                            </div>
                          ) : (
                            <>
                              <button className="needs" onClick={open}>
                                <b>{c.budget}</b>
                                <small>{c.requirement || 'No preferences'}</small>
                              </button>
                              <button className="feedback" onClick={open}>
                                <b>
                                  {c.propertyIds.length}{' '}
                                  {c.propertyIds.length === 1 ? 'property' : 'properties'}
                                </b>
                                <small>
                                  {m.likedCount} liked · {m.pendingCount} pending
                                </small>
                              </button>
                              <div>
                                <span className={'state ' + state}>
                                  {
                                    {
                                      expired: 'Expired',
                                      empty: 'No listings',
                                      warm: 'Interested',
                                      hot: 'Visit booked',
                                      unopened: 'Unopened',
                                      rejected: 'Declined',
                                      viewed: 'Viewed',
                                    }[state]
                                  }
                                </span>
                              </div>
                            </>
                          )}
                          <div className="tools">
                            {follow ? (
                              actions(c)
                            ) : (
                              <button
                                className="mini"
                                aria-label={'Edit ' + c.name}
                                title="Edit client"
                                onClick={() => edit(c)}
                              >
                                <Pencil />
                              </button>
                            )}
                            <button className="mini" aria-label={'Open ' + c.name} onClick={open}>
                              <ChevronRight />
                            </button>
                          </div>
                        </motion.article>
                      )
                    })}
                  </div>
                )}
              </>
            )}
            {isDetail && (
              <>
                <button className="back" onClick={() => setTab('clients')}>
                  <ArrowLeft />
                  All clients
                </button>
                <Heading title={activeClient.name} description={activeClient.phone}>
                  {actions(activeClient)}
                  <button className="action" onClick={() => edit(activeClient)}>
                    <Pencil />
                    Edit
                  </button>
                </Heading>
                <div className="profile strip">
                  <div>
                    <small>Budget</small>
                    <b>{activeClient.budget}</b>
                  </div>
                  <div>
                    <small>Requirement</small>
                    <b>{activeClient.requirement || 'Unspecified'}</b>
                  </div>
                  <div>
                    <small>First viewed</small>
                    <b>{activeClient.openedAt || 'Unopened'}</b>
                  </div>
                  <div>
                    <small>Link expiry</small>
                    <b>{activeClient.linkExpiresAt || 'No expiry'}</b>
                  </div>
                </div>
                <div className="toolbar">
                  <h2>Shared properties</h2>
                  <div className="tools">
                    <button className="secondary" onClick={copyShareUrl}>
                      <Copy />
                      Copy link
                    </button>
                    <button className="secondary" onClick={() => openBuyerLink(activeClient.shareToken)}>
                      <Smartphone />
                      Preview
                    </button>
                    <button
                      className="secondary"
                      onClick={async () => {
                        if (confirm('Disable the previous link? Feedback and expiry will stay the same.'))
                          try {
                            setLinkReadyClient(await rotateLink(activeClient.id))
                          } catch (e) {
                            notify(e.message, 'danger')
                          }
                      }}
                    >
                      Replace link
                    </button>
                  </div>
                </div>
                <Tabs
                  options={['all', 'liked', 'rejected', 'pending'].map((k) => [
                    k,
                    k[0].toUpperCase() +
                      k.slice(1) +
                      ' ' +
                      (k === 'all' ? clientProps.length : liveCounts[k]),
                  ])}
                  value={statusFilter}
                  set={setStatusFilter}
                />
                <div className="listing-grid">
                  {visibleProps.map((p) => (
                    <Listing
                      key={p.id}
                      p={p}
                      feedback={activeClient.responses[p.id] || { status: 'pending' }}
                    />
                  ))}
                </div>
                {!visibleProps.length && <Empty>No properties in this group.</Empty>}
              </>
            )}
            {(screen === 'properties' || screen === 'send') && (
              <>
                <Heading
                  title={screen === 'send' ? 'Share listings' : 'Properties'}
                  description={
                    screen === 'send'
                      ? 'Select properties to create a private buyer link.'
                      : agencyProperties.length + ' listings in your portfolio'
                  }
                >
                  <button className="action" onClick={() => listing(null)}>
                    <Plus />
                    Add Property
                  </button>
                </Heading>
                <div className="toolbar">
                  <Finder
                    value={propertySearch}
                    set={setPropertySearch}
                    placeholder="Search listings, areas or amenities"
                  />
                  <select
                    value={typeFilter}
                    aria-label="Property type"
                    onChange={(e) => setTypeFilter(e.target.value)}
                  >
                    {propertyFilterTabs.map((k) => (
                      <option key={k} value={k}>
                        {k === 'All' ? 'All types' : k}
                      </option>
                    ))}
                  </select>
                  <select
                    value={inventoryStatus}
                    aria-label="Availability"
                    onChange={(e) => filterStatus(e.target.value)}
                  >
                    {['All', 'Available', 'Hold', 'Sold'].map((k) => (
                      <option key={k} value={k}>
                        {k === 'All' ? 'All statuses' : k}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={screen === 'send' ? 'composer' : ''}>
                  <div>
                    {listingPager}
                    {inventory.length ? (
                      <div className="listing-grid">
                        {listings.map((p, i) => (
                          <Listing
                            key={p.id}
                            p={p}
                            index={i}
                            edit={() => listing(p)}
                            selected={pickedPropIds.includes(p.id)}
                            pick={screen === 'send' ? () => togglePicked(p.id) : null}
                          />
                        ))}
                      </div>
                    ) : (
                      <Empty>
                        {agencyProperties.length
                          ? 'No listings match these filters.'
                          : 'Add a property to start your portfolio.'}
                      </Empty>
                    )}
                  </div>
                  {screen === 'send' && (
                    <form className="paper compose" onSubmit={handleCreateLink}>
                      <h2>Buyer details</h2>
                      <p>{selection.length} selected</p>
                      <div className="picked">
                        {selection.map((p) => (
                          <button key={p.id} type="button" onClick={() => togglePicked(p.id)}>
                            {p.title}
                            <X size={14} />
                          </button>
                        ))}
                      </div>
                      <label>
                        Full name
                        <input
                          required
                          value={newClientName}
                          onChange={(e) => setNewClientName(e.target.value)}
                        />
                      </label>
                      <label>
                        WhatsApp number
                        <input
                          type="tel"
                          required
                          value={newClientPhone}
                          onChange={(e) => setNewClientPhone(e.target.value)}
                        />
                      </label>
                      <label>
                        Budget
                        <input value={newClientBudget} onChange={(e) => setNewClientBudget(e.target.value)} />
                      </label>
                      <label>
                        Expires on (optional)
                        <input
                          type="date"
                          min={officeTime().slice(0, 10)}
                          value={newClientExpiresAt}
                          onChange={(e) => setNewClientExpiresAt(e.target.value)}
                        />
                      </label>
                      {linkPhoneError && (
                        <p role="alert" className="failure">
                          {linkPhoneError}
                        </p>
                      )}
                      <button className="action" disabled={!selection.length || creating}>
                        <Link2 />
                        {creating ? 'Creating…' : 'Create buyer link'}
                      </button>
                    </form>
                  )}
                </div>
              </>
            )}
            {screen === 'calendar' && <SiteVisitCalendar />}
            {screen === 'whatsapp' && <WhatsAppReminders />}
          </motion.div>
        </AnimatePresence>
      </Workspace>
      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {propModalState.open && (
          <PropertyModal
            isOpen={propModalState.open}
            mode={propModalState.mode}
            property={propModalState.property}
            defaultCity={activeAgency.city.split(',')[0]}
            accent="#175343"
            onClose={() => setPropModalState({ open: false, mode: 'add', property: null })}
            onSave={handleSaveProperty}
            onDelete={deleteProperty}
          />
        )}
        {clientModalState.open && (
          <AddClientModal
            isOpen={clientModalState.open}
            mode={clientModalState.mode}
            client={clientModalState.client}
            properties={agencyProperties}
            accent="#175343"
            onClose={() => setClientModalState({ open: false, mode: 'add', client: null })}
            onCreate={handleCreateClientFromModal}
            onSave={updateClient}
            onDelete={deleteClient}
          />
        )}
        {linkReadyClient && (
          <LinkReadyModal
            isOpen={Boolean(linkReadyClient)}
            client={linkReadyClient}
            agencyName={activeAgency.name}
            accent="#175343"
            onClose={() => setLinkReadyClient(null)}
            onCopySuccess={() => notify('Share link copied to clipboard!', 'success')}
            onSendWhatsApp={(client, message) =>
              logWhatsApp({
                clientName: client.name,
                type: 'Share Link Sent',
                message,
              })
            }
            onPreviewBuyer={(token) => openBuyerLink(token)}
            onGoToLive={() => openClientDetails(linkReadyClient.id)}
          />
        )}
      </Suspense>
    </div>
  )
}
