import { motion, AnimatePresence } from 'framer-motion'
import { Heading, Initials, Tabs, Empty } from './TopBar'
import { whatsappNumber } from '../lib/phone'
import { visitOptions } from '../lib/time.js'
import React, { useState } from 'react'
import { ChevronDown, CheckCircle2, X, ExternalLink, MessageCircle, Plus, XCircle } from 'lucide-react'
import { useNeev } from '../context/NeevContext'

export function SiteVisitCalendar() {
  const { activeAgency, agencyVisits, agencyClients, agencyProperties, notify, updateVisitStatus, addVisit } =
    useNeev()
  const [showAdd, setShowAdd] = useState(false)
  const [clientId, setClientId] = useState(agencyClients[0]?.id || '')
  const [propertyId, setPropertyId] = useState(
    agencyProperties.find((p) => p.status === 'Available')?.id || '',
  )
  const [slot, setSlot] = useState(() => visitOptions()[0].replace(' ', 'T'))
  const [note, setNote] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    const client = agencyClients.find((c) => c.id === clientId)
    const prop = agencyProperties.find((p) => p.id === propertyId)
    if (!client || !prop || !slot.trim()) return
    try {
      await addVisit({
        clientId: client.id,
        clientName: client.name,
        propertyId: prop.id,
        propertyTitle: prop.title,
        slot: slot.replace('T', ' '),
        agent: activeAgency.ownerName,
        note: note.trim() || 'Added from calendar.',
      })
      setNote('')
      setShowAdd(false)
    } catch (error) {
      notify(error.message, 'danger')
    }
  }

  const [status, filter] = useState('all')
  const visits = agencyVisits
    .filter((v) => status === 'all' || v.status === status)
    .sort((a, b) => a.slot.localeCompare(b.slot))
  return (
    <>
      <Heading title="Site visits" description="Appointments across your office, in Indian Standard Time.">
        <button
          className="action"
          onClick={() => {
            if (!agencyClients.length || !agencyProperties.length)
              return notify('Add a client and a property first.', 'danger')
            setShowAdd(!showAdd)
          }}
        >
          {showAdd ? <X /> : <Plus />}
          {showAdd ? 'Close' : 'Schedule Visit'}
        </button>
      </Heading>
      <AnimatePresence>
        {showAdd && (
          <motion.form
            className="paper schedule"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onSubmit={handleSubmit}
          >
            <label>
              Client
              <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
                {agencyClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Property
              <select required value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
                <option value="">Choose a property</option>
                {agencyProperties
                  .filter((p) => p.status === 'Available')
                  .map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.title}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Date and time
              <input type="datetime-local" value={slot} required onChange={(e) => setSlot(e.target.value)} />
            </label>
            <label>
              Notes
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Gate, parking or contact"
              />
            </label>
            <button className="action">Save Visit</button>
          </motion.form>
        )}
      </AnimatePresence>
      <Tabs
        options={[
          'all',
          'confirmed',
          ...(agencyVisits.some((v) => v.status === 'pending') ? ['pending'] : []),
          'completed',
          'cancelled',
        ].map((s) => [s, s[0].toUpperCase() + s.slice(1)])}
        value={status}
        set={filter}
      />
      <div className="agenda">
        {visits.length ? (
          visits.map((v, i) => {
            const date = new Date(v.slot.replace(' ', 'T'))
            const dated = Number.isFinite(+date)
            return (
              <motion.article
                layout="position"
                key={v.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 8) * 0.035 }}
              >
                <time>
                  <strong>
                    {dated
                      ? date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
                      : v.slot.split(',')[0]}
                  </strong>
                  {dated
                    ? date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
                    : v.slot.split(',')[1]}
                </time>
                <div>
                  <b>{v.propertyTitle}</b>
                  <p>
                    {v.clientName} · {v.agent || activeAgency.ownerName}
                  </p>
                  {v.note && <small>{v.note}</small>}
                </div>
                <span className={'state ' + v.status}>{v.status}</span>
                <div className="tools">
                  {['confirmed', 'pending'].includes(v.status) && (
                    <>
                      <button className="secondary" onClick={() => updateVisitStatus(v.id, 'completed')}>
                        <CheckCircle2 />
                        Complete
                      </button>
                      <button
                        className="mini"
                        title="Cancel visit"
                        aria-label="Cancel visit"
                        onClick={() => {
                          if (confirm('Cancel this visit?')) updateVisitStatus(v.id, 'cancelled')
                        }}
                      >
                        <XCircle />
                      </button>
                    </>
                  )}
                </div>
              </motion.article>
            )
          })
        ) : (
          <Empty>No visits in this view.</Empty>
        )}
      </div>
    </>
  )
}
export function WhatsAppReminders() {
  const { activeAgency, agencyClients, agencyWhatsappLogs, logWhatsApp } = useNeev()
  const [selectedClientId, setSelectedClientId] = useState(agencyClients[0]?.id || '')
  const [templateType, setTemplateType] = useState('Reminder')

  const client = agencyClients.find((c) => c.id === selectedClientId) || agencyClients[0]

  const getMessage = () => {
    if (!client) return ''
    const url = `${window.location.origin}${window.location.pathname}?share=${client.shareToken}`
    if (templateType === 'Visit Confirm') {
      return `Hello ${client.name}, your site visit with ${activeAgency.name} is confirmed. Please reply if you need to change the time. Link: ${url}`
    }
    if (templateType === 'New Match') {
      return `Hello ${client.name}, we added new properties matching your budget (${client.budget}). View them here: ${url}`
    }
    return `Hello ${client.name}, here is your shortlist from ${activeAgency.name}. Please take a look when free and tap Like or Not Interested: ${url}`
  }

  const [draft, write] = useState(null)
  const message = draft ?? getMessage()
  const reset = () => write(null)
  const handleSend = () => logWhatsApp({ clientName: client.name, type: templateType, message })
  return (
    <>
      <Heading title="WhatsApp" description="Prepare a message, then send it in WhatsApp." />
      {!client ? (
        <Empty>Add a client to start a conversation.</Empty>
      ) : (
        <div className="pair">
          <form
            className="paper compose"
            onSubmit={(e) => {
              e.preventDefault()
              handleSend()
            }}
          >
            <h2>New message</h2>
            <label>
              Client
              <select
                value={client.id}
                onChange={(e) => {
                  setSelectedClientId(e.target.value)
                  reset()
                }}
              >
                {agencyClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.phone}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Template
              <select
                value={templateType}
                onChange={(e) => {
                  setTemplateType(e.target.value)
                  reset()
                }}
              >
                <option value="Reminder">Shortlist reminder</option>
                <option value="Visit Confirm">Visit confirmation</option>
                <option value="New Match">New match</option>
              </select>
            </label>
            <label>
              Message
              <textarea maxLength={3500} rows={7} value={message} onChange={(e) => write(e.target.value)} />
            </label>
            <div className="tools">
              <button className="secondary" disabled={!message.trim()} type="submit">
                Log reminder
              </button>
              {message.trim() && (
                <a
                  className="action"
                  href={
                    'https://wa.me/' + whatsappNumber(client.phone) + '?text=' + encodeURIComponent(message)
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle />
                  Open WhatsApp
                  <ExternalLink />
                </a>
              )}
            </div>
          </form>
          <section className="paper history">
            <h2>Activity log</h2>
            <p>Recorded actions, independent of delivery.</p>
            {!agencyWhatsappLogs.length && <Empty>No messages logged.</Empty>}
            {agencyWhatsappLogs.map((l) => (
              <details key={l.id}>
                <summary>
                  <Initials name={l.clientName} />
                  <div>
                    <b>{l.clientName}</b>
                    <small>
                      {l.type} · {l.time}
                    </small>
                  </div>
                  <ChevronDown />
                </summary>
                <p>{l.message}</p>
              </details>
            ))}
          </section>
        </div>
      )}
    </>
  )
}
