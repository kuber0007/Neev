import React, { Suspense, lazy, useEffect } from 'react'
import { MotionConfig, AnimatePresence, motion } from 'framer-motion'
import { NeevProvider, useNeev } from './context/NeevContext'
import { LandingShowcase } from './components/LandingShowcase'

const AgencyDashboard = lazy(() =>
  import('./components/AgencyDashboard').then((m) => ({ default: m.AgencyDashboard })),
)
const BuyerLinkView = lazy(() =>
  import('./components/BuyerLinkView').then((m) => ({ default: m.BuyerLinkView })),
)
const SuperAdminView = lazy(() =>
  import('./components/SuperAdminView').then((m) => ({ default: m.SuperAdminView })),
)
const SuperAdminLogin = lazy(() =>
  import('./components/SuperAdminLogin').then((m) => ({ default: m.SuperAdminLogin })),
)
const AuthModal = lazy(() => import('./components/AuthModal').then((m) => ({ default: m.AuthModal })))

function ViewLoader() {
  return (
    <div className="flex min-h-[75dvh] flex-col items-center justify-center gap-3 pt-20">
      <div
        className="h-9 w-9 animate-spin rounded-full border-[3px] border-slate-200"
        style={{ borderTopColor: 'var(--accent)' }}
      />
      <span className="text-[12.5px] font-bold text-slate-500">Loading…</span>
    </div>
  )
}

function ToastPortal() {
  const { toast } = useNeev()
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          role="status"
          key={toast.id}
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.96 }}
          className={`pointer-events-none fixed bottom-20 left-1/2 z-[120] max-w-[92vw] -translate-x-1/2 text-center rounded-full border px-5 py-2.5 text-[12.5px] font-bold shadow-2xl backdrop-blur-md md:bottom-6 md:text-[13px] ${
            toast.tone === 'success'
              ? 'border-emerald-300 bg-emerald-600 text-white'
              : toast.tone === 'danger'
                ? 'border-rose-300 bg-rose-600 text-white'
                : 'border-slate-700 bg-slate-900 text-white'
          }`}
        >
          {toast.message}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function NeevShell() {
  const { isAdminPortal, authChecked, authUser, view, showAuthModal, setShowAuthModal } = useNeev()

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [view, isAdminPortal])

  if (!authChecked) {
    return <ViewLoader />
  }

  // ========== SEPARATE SUPER ADMIN PORTAL (admin.domain.com) ==========
  if (isAdminPortal) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-[100dvh]">
          <Suspense fallback={<ViewLoader />}>
            {authUser?.role === 'admin' ? <SuperAdminView /> : <SuperAdminLogin />}
          </Suspense>
          <ToastPortal />
        </div>
      </MotionConfig>
    )
  }

  // ========== NORMAL CLIENT SITE (domain.com) — NO ADMIN ACCESS ==========
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-[100dvh]">
        {view === 'landing' && <LandingShowcase />}
        <Suspense fallback={<ViewLoader />}>
          {view === 'agency' &&
            (authUser?.role === 'owner' ? <AgencyDashboard /> : <LandingShowcase openLoginOnMount />)}
          {view === 'buyer' && <BuyerLinkView />}
          {showAuthModal && <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />}
        </Suspense>
        <ToastPortal />
      </div>
    </MotionConfig>
  )
}

export default function App() {
  return (
    <NeevProvider>
      <NeevShell />
    </NeevProvider>
  )
}
