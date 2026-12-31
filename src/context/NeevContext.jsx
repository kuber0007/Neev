import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { INITIAL_STATE, COPY } from '../data/seedData'
import { api, identify, subscribeEvents } from '../lib/api'

const fallbackAgency = { id: '', name: 'Neev', city: '', initials: 'N', accent: '#145442', modules: {} }
const NeevContext = createContext(null)

function detectAdminPortal() {
  if (typeof window === 'undefined') return false
  const host = window.location.hostname.toLowerCase()
  const path = window.location.pathname.toLowerCase()
  const params = new URLSearchParams(window.location.search)
  return (
    host.startsWith('admin.') ||
    params.get('portal') === 'admin' ||
    path === '/admin' ||
    path.startsWith('/admin/')
  )
}

function getInitialRoute(isAdminPortal) {
  if (typeof window === 'undefined') return { view: 'landing', shareToken: null }
  if (isAdminPortal) return { view: 'admin', shareToken: null }
  const params = new URLSearchParams(window.location.search)
  const share = params.get('share')
  if (share) return { view: 'buyer', shareToken: share }
  return { view: 'landing', shareToken: null }
}

export function NeevProvider({ children }) {
  const isAdminPortal = useMemo(detectAdminPortal, [])
  const routeInit = useMemo(() => getInitialRoute(isAdminPortal), [isAdminPortal])

  const [state, setState] = useState(INITIAL_STATE)
  const [backendConnected, setBackendConnected] = useState(false)
  const [authUser, setAuthUser] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [showAuthModal, setShowAuthModal] = useState(false)

  const [view, setView] = useState(routeInit.view)
  useEffect(() => {
    if (view === 'agency' && location.pathname.startsWith('/contact')) history.replaceState(null, '', '/')
  }, [view])
  const [agencyTab, setAgencyTab] = useState('clients')
  const [activeAgencyId, setActiveAgencyId] = useState('ag-nayak')
  const [activeClientId, setActiveClientId] = useState('cl-nikhil')
  const [activeShareToken, setActiveShareToken] = useState(routeInit.shareToken || '')
  const [publicShareData, setPublicShareData] = useState(null)
  const [publicShareError, setPublicShareError] = useState(null)
  const revision = useRef(0)
  const [toast, setToast] = useState(null)
  const toastTimerRef = useRef(null)

  const notify = useCallback((message, tone = 'default') => {
    setToast({ message, tone, id: Date.now() })
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), 3200)
  }, [])

  const clearSession = useCallback(() => {
    identify(null)
    revision.current++
    setAuthUser(null)
    setState(INITIAL_STATE)
    setPublicShareData(null)
    setActiveShareToken('')
    setView(isAdminPortal ? 'admin' : 'landing')
  }, [isAdminPortal])
  const refreshFromServer = useCallback(async () => {
    const id = ++revision.current
    try {
      const data = await api.bootstrap()
      if (id !== revision.current) return
      setState({ ...INITIAL_STATE, ...data })
      setBackendConnected(true)
      return true
    } catch (error) {
      if (id !== revision.current) return
      if ([401, 403].includes(error.status)) clearSession()
      setBackendConnected(false)
      notify(error.message, 'danger')
      return false
    }
  }, [clearSession, notify])

  // Load public buyer link when shareToken is active
  const loadPublicShare = useCallback(async (token) => {
    if (!token) return
    try {
      const res = await api.getShare(token)
      setPublicShareData(res)
      setPublicShareError(null)
      setBackendConnected(true)
    } catch (err) {
      setPublicShareData(null)
      setPublicShareError(
        err?.status === 410
          ? { expired: true, message: err.message }
          : { expired: false, message: err?.message || 'Share link not found' },
      )
    }
  }, [])

  useEffect(() => {
    let active = true
    async function init() {
      if (routeInit.shareToken) return loadPublicShare(routeInit.shareToken)
      const { user } = await api.me()
      if (!active || !user || user.role !== (isAdminPortal ? 'admin' : 'owner')) return
      identify(user)
      if ((await refreshFromServer()) && active) {
        setAuthUser(user)
        if (user.agencyId) setActiveAgencyId(user.agencyId)
        setView(isAdminPortal ? 'admin' : location.pathname.startsWith('/contact') ? 'landing' : 'agency')
      }
    }
    init()
      .catch((error) => {
        if (active && error.status !== 401) notify('Connection unavailable. Reload to retry.', 'danger')
      })
      .finally(() => {
        if (active) setAuthChecked(true)
      })
    return () => {
      active = false
    }
  }, [isAdminPortal, routeInit, loadPublicShare, refreshFromServer, notify])

  useEffect(() => {
    if (!authUser) return
    let timer
    const unsubscribe = subscribeEvents((evt) => {
      if (evt.payload?.toast) notify(evt.payload.toast, evt.payload.tone)
      clearTimeout(timer)
      timer = setTimeout(refreshFromServer, 250)
    })
    const sync = () => {
      if (!document.hidden) refreshFromServer()
    }
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearTimeout(timer)
      unsubscribe()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [authUser, notify, refreshFromServer])

  const activeAgency = useMemo(() => {
    if (view === 'buyer' && publicShareData?.agency) {
      return publicShareData.agency
    }
    if (authUser?.role === 'owner' && authUser.agencyId) {
      return state.agencies.find((a) => a.id === authUser.agencyId) || state.agencies[0] || fallbackAgency
    }
    return state.agencies.find((a) => a.id === activeAgencyId) || state.agencies[0] || fallbackAgency
  }, [state.agencies, authUser, activeAgencyId, view, publicShareData])

  useEffect(() => {
    if (!activeAgency?.accent) return
    document.documentElement.style.setProperty('--accent', activeAgency.accent)
    document.documentElement.style.setProperty('--accent-soft', `${activeAgency.accent}22`)
  }, [activeAgency?.accent])

  const t = useMemo(() => COPY.en, [])

  // For buyer view, merge publicShareData so zero-login buyers see real server data immediately
  const allProperties = useMemo(() => {
    if (view === 'buyer' && publicShareData?.properties) {
      return publicShareData.properties
    }
    return state.properties
  }, [view, publicShareData, state.properties])

  const allClients = useMemo(() => {
    if (view === 'buyer') {
      return publicShareData ? [publicShareData.client] : []
    }
    return state.clients
  }, [view, publicShareData, state.clients])

  const agencyProperties = useMemo(
    () => state.properties.filter((p) => p.agencyId === activeAgency.id),
    [state.properties, activeAgency.id],
  )
  const agencyClients = useMemo(
    () => state.clients.filter((c) => c.agencyId === activeAgency.id),
    [state.clients, activeAgency.id],
  )
  const agencyVisits = useMemo(
    () => state.visits.filter((v) => v.agencyId === activeAgency.id),
    [state.visits, activeAgency.id],
  )
  const agencyWhatsappLogs = useMemo(
    () => state.whatsappLogs.filter((l) => l.agencyId === activeAgency.id),
    [state.whatsappLogs, activeAgency.id],
  )

  useEffect(() => {
    if (agencyClients.length > 0 && !agencyClients.some((c) => c.id === activeClientId)) {
      setActiveClientId(agencyClients[0].id)
    }
  }, [agencyClients, activeClientId])

  const switchAgency = useCallback(
    (agencyId) => {
      // Only Super Admin can switch between offices!
      if (authUser?.role === 'owner' && agencyId !== authUser.agencyId) return
      setActiveAgencyId(agencyId)
      const ag = state.agencies.find((a) => a.id === agencyId)
      if (ag) notify(`Switched view to ${ag.name}`, 'accent')
    },
    [authUser, state.agencies, notify],
  )

  const navigateToFeature = useCallback(
    (featureTab) => {
      if (!authUser && !isAdminPortal) {
        setShowAuthModal(true)
        return
      }
      setAgencyTab(featureTab)
      setView('agency')
    },
    [authUser, isAdminPortal],
  )

  const openClientDetails = useCallback((clientId) => {
    setActiveClientId(clientId)
    setAgencyTab('client-detail')
    setView('agency')
  }, [])

  const openBuyerLink = useCallback(
    async (shareToken) => {
      setActiveShareToken(shareToken)
      await loadPublicShare(shareToken)
      setView('buyer')
    },
    [loadPublicShare],
  )

  // Strictly separated Login (no public signup!)
  const login = useCallback(
    async (email, password, portal = isAdminPortal ? 'admin' : 'client') => {
      const res = await api.login(email, password, portal)
      identify(res.user)
      if (!(await refreshFromServer())) throw Error('Unable to load workspace. Try again.')
      setAuthUser(res.user)
      if (res.user.agencyId) setActiveAgencyId(res.user.agencyId)
      if (portal === 'admin') {
        setView('admin')
      } else {
        setAgencyTab('clients')
        setView('agency')
      }
      return res.user
    },
    [isAdminPortal, refreshFromServer],
  )

  const logout = useCallback(async () => {
    try {
      await api.logout()
      clearSession()
      notify('Signed out', 'accent')
    } catch (error) {
      notify('Sign out failed. Check your connection and retry.', 'danger')
    }
  }, [clearSession, notify])

  const recordBuyerResponse = useCallback(
    async ({ shareToken, propertyId, status, reason = '', note = '', visitSlot = '' }) => {
      try {
        const result = await api.respondShare(shareToken, { propertyId, status, reason, note, visitSlot })
        setPublicShareData((prev) => prev && { ...prev, client: result.client })
        if (authUser) await refreshFromServer()
        notify(
          visitSlot ? 'Visit booked' : status === 'liked' ? 'Added to favourites' : 'Feedback sent',
          'success',
        )
        return true
      } catch (err) {
        notify(err.message || 'Could not save response', 'danger')
      }
    },
    [loadPublicShare, authUser, refreshFromServer, notify],
  )

  const addProperty = useCallback(
    async (prop, videoInfo = null) => {
      const created = await api.createProperty({
        ...prop,
        agencyId: activeAgency.id,
        videoUrl: videoInfo?.url || '',
        videoName: videoInfo?.name || '',
      })
      await refreshFromServer()
      notify(`Added "${created.title}" to Properties`, 'success')
      return created.id
    },
    [activeAgency.id, refreshFromServer, notify],
  )

  const updateProperty = useCallback(
    async (propertyId, patch, videoInfo = undefined) => {
      const payload = { ...patch }
      if (videoInfo !== undefined) {
        payload.videoUrl = videoInfo?.url || ''
        payload.videoName = videoInfo?.name || ''
      }
      const updated = await api.updateProperty(propertyId, payload)
      await refreshFromServer()
      notify(`Saved "${updated.title}"`, 'success')
    },
    [refreshFromServer, notify],
  )

  const deleteProperty = useCallback(
    async (propertyId) => {
      await api.deleteProperty(propertyId)
      await refreshFromServer()
      notify('Property deleted', 'danger')
    },
    [refreshFromServer, notify],
  )

  const createClientWithLink = useCallback(
    async (payload) => {
      const created = await api.createClient({
        ...payload,
        agencyId: activeAgency.id,
      })
      await refreshFromServer()
      setActiveClientId(created.id)
      setActiveShareToken(created.shareToken)
      notify(`Saved ${created.name}`, 'success')
      return created
    },
    [activeAgency.id, refreshFromServer, notify],
  )

  const updateClient = useCallback(
    async (clientId, payload) => {
      const updated = await api.updateClient(clientId, payload)
      await refreshFromServer()
      notify(`Saved "${updated.name}"`, 'success')
      return updated
    },
    [refreshFromServer, notify],
  )

  const deleteClient = useCallback(
    async (clientId) => {
      await api.deleteClient(clientId)
      if (activeClientId === clientId && agencyTab === 'client-detail') {
        setAgencyTab('clients')
      }
      await refreshFromServer()
      notify('Client deleted', 'danger')
    },
    [activeClientId, agencyTab, refreshFromServer, notify],
  )

  const logWhatsApp = useCallback(
    async ({ clientName, type, message }) => {
      if (!authUser || !activeAgency.modules.whatsapp) return
      try {
        await api.createWaLog({ agencyId: activeAgency.id, clientName, type, message })
        await refreshFromServer()
        notify(`WhatsApp ${type.toLowerCase()} logged`, 'success')
      } catch {
        notify('Could not save WhatsApp activity', 'danger')
      }
    },
    [authUser, activeAgency.id, activeAgency.modules.whatsapp, refreshFromServer, notify],
  )

  const updateVisitStatus = useCallback(
    async (visitId, status) => {
      try {
        await api.updateVisitStatus(visitId, status)
      } catch (error) {
        notify(error.message, 'danger')
        return
      }
      await refreshFromServer()
      notify(`Visit marked ${status}`, 'accent')
    },
    [refreshFromServer, notify],
  )

  const addVisit = useCallback(
    async (visit) => {
      await api.createVisit({ ...visit, agencyId: activeAgency.id })
      await refreshFromServer()
      notify(`Visit scheduled for ${visit.clientName}`, 'success')
    },
    [activeAgency.id, refreshFromServer, notify],
  )

  // Super Admin ONLY
  const createAgency = useCallback(
    async (payload) => {
      const created = await api.createAgency(payload)
      await refreshFromServer()
      notify(`Registered "${created.name}" with login access!`, 'success')
      return created
    },
    [refreshFromServer, notify],
  )

  const updateAgency = useCallback(
    async (agencyId, patch) => {
      try {
        await api.updateAgency(agencyId, patch)
      } catch (error) {
        notify(error.message, 'danger')
        return false
      }
      await refreshFromServer()
    },
    [refreshFromServer],
  )

  const editAgency = useCallback(async (id, patch) => {
    const updated = await api.updateAgency(id, patch)
    await refreshFromServer()
    notify('Office details updated.', 'success')
    return updated
  }, [refreshFromServer, notify])
  const deleteAgency = useCallback(async (id, confirmation) => {
    const result = await api.deleteAgency(id, confirmation)
    await refreshFromServer()
    notify(result.message, 'success')
  }, [refreshFromServer, notify])

  const toggleAgencyModule = useCallback(
    async (agencyId, moduleKey) => {
      const target = state.agencies.find((a) => a.id === agencyId)
      if (!target) return
      const nextModules = { ...target.modules, [moduleKey]: !target.modules[moduleKey] }
      if ((await updateAgency(agencyId, { modules: nextModules })) === false) return
      notify(`Updated ${moduleKey} module`, 'accent')
    },
    [state.agencies, updateAgency, notify],
  )

  const updateAdminCredentials = useCallback(
    async (payload) => {
      const res = await api.updateAdminCredentials(payload)
      setAuthUser(res.user)
      notify('Admin login credentials updated!', 'success')
      return res.user
    },
    [notify],
  )

  const value = {
    isAdminPortal,
    authChecked,
    t,
    view,
    setView,
    agencyTab,
    setAgencyTab,
    navigateToFeature,
    openClientDetails,
    backendConnected,
    authUser,
    showAuthModal,
    setShowAuthModal,
    login,
    logout,
    agencies: state.agencies,
    activeAgency,
    activeAgencyId,
    switchAgency,
    activeClientId,
    setActiveClientId,
    activeShareToken,
    setActiveShareToken,
    publicShareData,
    publicShareError,

    openBuyerLink,
    agencyProperties,
    agencyClients,
    agencyVisits,
    agencyWhatsappLogs,
    allProperties,
    allClients,
    recordBuyerResponse,
    addProperty,
    updateProperty,
    deleteProperty,
    rotateLink: async (id) => {
      const client = await api.rotateLink(id)
      await refreshFromServer()
      return client
    },
    createClientWithLink,
    updateClient,
    deleteClient,
    logWhatsApp,
    updateVisitStatus,
    addVisit,
    createAgency,
    editAgency,
    deleteAgency,
    updateAgency,
    toggleAgencyModule,
    updateAdminCredentials,

    notify,
    toast,
  }

  return <NeevContext.Provider value={value}>{children}</NeevContext.Provider>
}

export function useNeev() {
  const ctx = useContext(NeevContext)
  if (!ctx) throw new Error('useNeev must be used inside NeevProvider')
  return ctx
}
