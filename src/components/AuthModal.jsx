import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, X, Eye, EyeOff } from 'lucide-react'
import { dialogFocus } from '../lib/dialog'
import { useNeev } from '../context/NeevContext'
import { Mark } from './TopBar'

export function AuthModal({ admin = false, onClose }) {
  const { login } = useNeev()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [visible, toggle] = useState(false)
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape' && !busy) onClose?.()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose, busy])
  async function submit(e) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      await login(data.get('email').trim(), data.get('password'), admin ? 'admin' : 'client')
      onClose?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <motion.div
      className={'entry ' + (admin ? 'entry-admin' : '')}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      onClick={() => !busy && onClose?.()}
    >
      <motion.div
        className="entry-box"
        role={admin ? 'main' : 'dialog'}
        aria-modal={admin ? undefined : true}
        ref={admin ? undefined : dialogFocus}
        aria-label={admin ? 'Administrator login' : 'Office login'}
        initial={{ y: 22, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="entry-photo">
          <Mark />
        </div>
        <form onSubmit={submit}>
          {!admin && (
            <button
              type="button"
              className="mini exit"
              aria-label="Close login"
              disabled={busy}
              onClick={onClose}
            >
              <X size={19} />
            </button>
          )}
          <small className="overline">{admin ? 'Administration' : 'Office access'}</small>
          <h1>{admin ? 'Admin sign in' : 'Welcome back'}</h1>
          <p>
            {admin ? 'Manage offices and account access.' : 'Sign in to manage your properties and clients.'}
          </p>
          <label>
            Email address
            <input type="email" name="email" autoComplete="username" placeholder="you@office.com" required />
          </label>
          <label>
            Password
            <div className="pw">
              <input
                type={visible ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                required
              />
              <button
                type="button"
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => toggle(!visible)}
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          {error && (
            <p className="failure" role="alert">
              {error}
            </p>
          )}
          <button className="action" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={18} />
          </button>
          {!admin && <p className="footnote">Your administrator provides office credentials.</p>}
        </form>
      </motion.div>
    </motion.div>
  )
}
