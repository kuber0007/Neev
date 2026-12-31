import { useState, useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Menu, X, LogOut, CalendarDays, ChevronRight, Search, ArrowUpRight } from 'lucide-react'
import { useNeev } from '../context/NeevContext'
import { dialogFocus } from '../lib/dialog'

export function Mark() {
  return (
    <span className="mark">
      <svg width="34" height="34" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="3">
        <path d="M4 32V13L18 4l14 9v19M11 32V15l14 13V12" />
      </svg>
      Neev
    </span>
  )
}
export function Initials({ name }) {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
  return (
    <span className={'monogram tint' + (name.charCodeAt(0) % 5)} aria-hidden="true">
      {letters}
    </span>
  )
}
function Facade() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 140"
      className="facade"
      fill="none"
      stroke="currentColor"
      strokeWidth=".8"
    >
      <circle cx="184" cy="52" r="29" fill="#dfb07b" stroke="none" />
      <path fill="#123e35" d="M-2 69 112 19l73 32v29l57-17v79H-2Z" />
      {Array.from({ length: 7 }, (_, i) => (
        <path
          key={i}
          transform={'translate(0 ' + i * 16 + ')'}
          d="M-2 69 112 19l73 32v13l-73-30L-2 82M-2 73 112 23l73 31"
        />
      ))}
      <path d="M112 19v121M121 23v117M103 24v116M184 80l60-18m-60 34 60-17m-60 33 60-16m-60 32 60-15" />
    </svg>
  )
}
export function Workspace({ items, active, onSelect, children, admin = false }) {
  const { authUser, activeAgency, logout, setView } = useNeev()
  const [open, toggle] = useState(false)
  useEffect(() => {
    const close = (e) => {
      if (e.key === 'Escape') toggle(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [])
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [active])
  const selected = items.find((x) => x.id === active)
  const rail = (
    <>
      <div className="rail-top">
        <button
          aria-label={admin ? 'Office directory' : 'Neev home'}
          onClick={() => {
            toggle(false)
            admin ? onSelect('offices') : setView('landing')
          }}
        >
          <Mark />
        </button>
        <button className="mobile-toggle" onClick={() => toggle(false)} aria-label="Close navigation">
          <X />
        </button>
      </div>
      <div className="office-name">
        <Initials name={admin ? 'Platform Admin' : activeAgency.name} />
        <div>
          <b>{admin ? 'Administration' : activeAgency.name}</b>
          <small>{admin ? 'Platform access' : activeAgency.city}</small>
        </div>
      </div>
      <nav>
        {items.map(({ id, label, icon: Icon, group }) => (
          <div key={id}>
            {group && <small className="overline">{group}</small>}
            <button
              aria-current={id === active ? 'page' : undefined}
              onClick={() => {
                toggle(false)
                onSelect(id)
              }}
            >
              {id === active && (
                <motion.span
                  className="rail-active"
                  layoutId="activeRail"
                  transition={{ type: 'spring', stiffness: 420, damping: 39 }}
                />
              )}
              <Icon size={18} />
              <span>{label}</span>
            </button>
          </div>
        ))}
      </nav>
      <Facade />
      <div className="rail-person">
        <Initials name={authUser.name} />
        <div>
          <b>{authUser.name}</b>
          <small>{admin ? 'Administrator' : 'Office owner'}</small>
        </div>
        <button title="Sign Out" aria-label="Sign Out" onClick={logout}>
          <LogOut size={18} />
        </button>
      </div>
    </>
  )
  return (
    <div className="studio">
      <aside className="rail desktop-rail">{!open && rail}</aside>
      <AnimatePresence>
        {open && (
          <motion.div
            className="veil"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            ref={dialogFocus}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => toggle(false)}
          >
            <motion.aside
              className="rail"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
            >
              {rail}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="desk">
        <header className="deskbar">
          <button className="mobile-toggle" aria-label="Open navigation" onClick={() => toggle(true)}>
            <Menu />
          </button>
          <span>{admin ? 'Platform' : activeAgency.name}</span>
          <ChevronRight size={14} />
          <strong>{selected?.label}</strong>
          <time>
            <CalendarDays size={16} />
            {new Date().toLocaleDateString('en-IN', {
              timeZone: 'Asia/Kolkata',
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </time>
          {!admin && (
            <button className="quick-link" onClick={() => onSelect('send')}>
              New link <ArrowUpRight size={16} />
            </button>
          )}
        </header>
        <main className="canvas">{children}</main>
      </div>
    </div>
  )
}
export function Heading({ title, description, children }) {
  return (
    <div className="section-head">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <div className="tools">{children}</div>
    </div>
  )
}
export function Finder({ value, set, placeholder }) {
  const [draft, write] = useState(value)
  useEffect(() => write(value), [value])
  useEffect(() => {
    if (value === draft) return
    const t = setTimeout(() => set(draft), 220)
    return () => clearTimeout(t)
  }, [draft, value, set])
  return (
    <label className="finder">
      <Search size={17} />
      <input
        type="search"
        aria-label={placeholder}
        value={draft}
        placeholder={placeholder}
        onChange={(e) => write(e.target.value)}
      />
    </label>
  )
}
export function Tabs({ options, value, set }) {
  return (
    <div className="segments">
      {options.map(([id, label]) => (
        <button key={id} aria-pressed={id === value} onClick={() => set(id)}>
          {label}
        </button>
      ))}
    </div>
  )
}
export function Stats({ items }) {
  return (
    <div className="ledger">
      {items.map(([label, value, Icon, action], i) => {
        const Tag = action ? 'button' : 'div'
        return (
          <Tag key={label} onClick={action}>
            <span>
              <Icon size={17} />
              {label}
            </span>
            <motion.strong
              key={value}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.045 }}
            >
              {value}
            </motion.strong>
            {action && <ArrowUpRight className="jump" size={17} />}
          </Tag>
        )
      })}
    </div>
  )
}
export function Empty({ children }) {
  return <div className="empty">{children}</div>
}
