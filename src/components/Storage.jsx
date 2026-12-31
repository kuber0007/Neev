import React, { useState, useEffect, useRef } from 'react'
import { api } from '../lib/api'
import { Heading } from './TopBar'
import { HardDrive, RefreshCw } from 'lucide-react'
const size = (n) => (n / 1048576).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' MiB'
export default function Storage() {
  const [data, set] = useState(null),
    [busy, work] = useState(false),
    [message, say] = useState(''),
    [q, search] = useState('')
  const serial = useRef(0)
  async function load() {
    const n = ++serial.current
    try {
      const d = await api.storage()
      if (serial.current === n) set(d)
    } catch (e) {
      say(e.message)
    }
  }
  useEffect(() => {
    load()
    const t = setInterval(() => {
      if (!document.hidden) load()
    }, 6000)
    return () => clearInterval(t)
  }, [])
  async function run(action, id, amount) {
    if (busy) return
    if (
      action === 'retire' &&
      !confirm(
        'Permanently delete tracked copies on ' +
          id +
          '? This also clears rollback to that account. This cannot be undone.',
      )
    )
      return
    work(true)
    say('Working…')
    try {
      await api.manage({ action, id, amount })
      say(
        {
          test: 'Write, read and delete verified.',
          quota: 'Limit saved.',
          reload: 'Profiles reloaded.',
          retire: 'Removal queued.',
        }[action] || 'Updated. Copies run in the background.',
      )
      await load()
    } catch (e) {
      say(e.message)
    } finally {
      work(false)
    }
  }
  const btn = (title, action, id) => (
    <button type="button" disabled={busy} onClick={() => run(action, id)}>
      {title}
    </button>
  )
  return (
    <section className="storage">
      <Heading title="Media storage" description="Manage copies of property photos and tours.">
        <button className="action" disabled={busy} onClick={() => run('reload')}>
          <RefreshCw size={16} />
          Reload accounts
        </button>
      </Heading>
      <p role="status">{message}</p>
      {data && (
        <>
          <article className="paper">
            <h2>
              <HardDrive size={20} />
              Primary · {data.main}
            </h2>
            <p>
              {data.total} files on persistent local disk · Backup {data.backup || 'off'} · Switching starts a
              verified copy of all files. Previous copies stay available.
            </p>
            {data.notice && <strong>{data.notice}</strong>}
            <div>
              {data.main !== 'local' && btn('Use local', 'primary', 'local')}
              {data.backup && btn('Stop backup', 'backup', 'local')}
              {data.previous !== data.main && btn('Roll back to ' + data.previous, 'rollback')}
            </div>
          </article>
          {!data.profiles.length && (
            <article className="paper">
              <h2>Connect an account</h2>
              <p>
                Add a named profile to the private storage file on your server, then reload accounts. Keys
                stay on the server.
              </p>
            </article>
          )}
          {data.profiles.map((p) => (
            <article className="paper" key={p.id}>
              <h2>
                {p.id} · {p.type} {p.cooling ? ' · Retrying later' : ''}
              </h2>
              <progress max={data.total || 1} value={p.ready} />
              <p>
                {p.ready} of {data.total} verified · {size(p.bytes)} · {p.waiting} queued · {p.failed} failed
                · {p.removing} deletions pending
              </p>
              <div>
                {btn('Test connection', 'test', p.id)}
                {data.main !== p.id && btn('Make primary', 'primary', p.id)}
                {data.main !== p.id && data.backup !== p.id && btn('Use as backup', 'backup', p.id)}
                {btn('Copy all', 'copy', p.id)}
                {btn('Retry', 'retry', p.id)}
                {![data.main, data.backup].includes(p.id) &&
                  p.ready > 0 &&
                  btn('Remove copies', 'retire', p.id)}
              </div>
            </article>
          ))}
          <article className="paper">
            <h2>Office limits</h2>
            <input
              type="search"
              placeholder="Find an office"
              aria-label="Find an office"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {data.offices
              .filter((o) => o.name.toLowerCase().includes(q.toLowerCase()))
              .map((o) => (
                <form
                  key={o.id + o.quota}
                  onSubmit={(e) => {
                    e.preventDefault()
                    run('quota', o.id, e.target.elements.amount.value)
                  }}
                >
                  <span>
                    {o.name} · {size(o.bytes)} used
                  </span>
                  <label>
                    <input
                      name="amount"
                      type="number"
                      min="1"
                      max="9999999"
                      defaultValue={o.quota / 1048576}
                      required
                    />{' '}
                    MiB
                  </label>
                  <button disabled={busy}>Save limit</button>
                </form>
              ))}
          </article>
        </>
      )}
    </section>
  )
}
