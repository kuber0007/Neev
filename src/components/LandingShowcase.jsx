import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Heart,
  Link2,
  MapPin,
  UsersRound,
  Check,
  ChevronDown,
} from 'lucide-react'
import { useNeev } from '../context/NeevContext'
import { useState } from 'react'
import './landing.css'

const steps = [
  [Building2, 'Organise listings', 'Keep photos, tours, prices and availability together for each property.'],
  [Link2, 'Share a shortlist', 'Choose homes for a buyer and send one branded link through WhatsApp.'],
  [UsersRound, 'Follow up', 'See favourites and feedback in your office and plan the next call.'],
]
const questions = [
  [
    'Do buyers need an account?',
    'No. Anyone with the private link can open it, view homes and leave feedback. Share it only with the intended buyer.',
  ],
  [
    'How do I get office access?',
    'Your platform administrator creates your office and provides your sign-in email and password.',
  ],
  [
    'Can I limit access to a shortlist?',
    'Yes. Set an expiry date when creating or editing the buyer link. Deleting the client also removes access.',
  ],
]
export function LandingShowcase() {
  const { authUser, setView, setShowAuthModal } = useNeev()
  const [liked, like] = useState(false)
  const contact = location.pathname.replace(/\/$/, '') === '/contact'
  const go = () => (authUser ? setView('agency') : setShowAuthModal(true))
  return (
    <div className="intro">
      <header>
        <div className="wrap mast">
          <a className="wordmark" href="/" aria-label="Neev home">
            <svg
              width="36"
              height="36"
              viewBox="0 0 36 36"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.3"
            >
              <path d="M4 32V13L18 4l14 9v19M11 32V15l14 13V12" />
            </svg>
            Neev
          </a>
          <nav>
            <a href="/#workflow">How it works</a>
            <a href="/#questions">FAQs</a>
            <a href="/contact" aria-current={contact ? 'page' : undefined}>
              Contact
            </a>
          </nav>
          <a className="contact-mobile" href="/contact">
            Contact
          </a>
          <button onClick={go}>
            {authUser ? 'My office' : 'Office login'}
            <ArrowUpRight size={17} />
          </button>
        </div>
      </header>
      <main className="wrap">
        {contact ? (
          <section className="reach">
            <div>
              <div className="kicker">Contact</div>
              <h1>
                Get in <em>touch.</em>
              </h1>
              <p>
                For office access, product questions or support, reach Build with AgentX by email or
                Instagram.
              </p>
              <a href="mailto:buildwithagentx@gmail.com">
                <span>
                  <small>Email</small>buildwithagentx@gmail.com
                </span>
                <ArrowUpRight />
              </a>
              <a
                href="https://www.instagram.com/build_with_agentx/"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>
                  <small>Instagram</small>@build_with_agentx
                </span>
                <ArrowUpRight />
              </a>
              <a href="/">
                Back to home <ArrowRight size={16} />
              </a>
            </div>
            <img src="/example-2.webp" alt="Garden terrace overlooking the city" />
          </section>
        ) : (
          <>
            <section className="lead">
              <div>
                <div className="kicker">Real estate CRM</div>
                <h1>
                  Share homes.
                  <br />
                  Know what
                  <br />
                  <em>buyers love.</em>
                </h1>
                <p>
                  Send a personalised property shortlist on WhatsApp. See which homes buyers like, why they
                  pass and when they want to visit.
                </p>
                <div className="actions">
                  <button onClick={go}>
                    {authUser ? 'Open my office' : 'Sign in to Neev'}
                    <ArrowRight size={18} />
                  </button>
                  <a href="#workflow">
                    How it works <ChevronDown size={16} />
                  </a>
                </div>
              </div>
              <figure>
                <img
                  width="1024"
                  height="1024"
                  src="/villa.webp"
                  alt="Contemporary villa with a landscaped garden"
                  fetchPriority="high"
                />
                <div className="sample">Buyer preview</div>
                <button
                  className="fave"
                  aria-label="Like sample property"
                  aria-pressed={liked}
                  onClick={() => like(!liked)}
                >
                  <Heart size={22} fill={liked ? 'currentColor' : 'none'} />
                </button>
                <figcaption>
                  <div>
                    <strong>The Palm Villa</strong>
                    <span>
                      <MapPin size={15} /> Nipania, Indore
                    </span>
                  </div>
                  <b>₹2.4 Cr</b>
                </figcaption>
                <div className="activity" aria-live="polite">
                  {liked ? <Heart fill="currentColor" /> : <CalendarDays />}
                  <div>
                    <b>{liked ? 'Added to favourites' : 'Visit booked'}</b>
                    <small>{liked ? 'The Palm Villa' : 'Sunday at 11:00 AM'}</small>
                  </div>
                  <Check size={17} />
                </div>
              </figure>
            </section>
            <section id="workflow" aria-label="How it works">
              {steps.map(([Icon, name, copy]) => (
                <article key={name}>
                  <Icon size={24} />
                  <div>
                    <h2>{name}</h2>
                    <p>{copy}</p>
                  </div>
                </article>
              ))}
            </section>
            <section id="questions">
              <h2>Common questions</h2>
              <div>
                {questions.map(([q, a]) => (
                  <details key={q}>
                    <summary>
                      {q}
                      <ChevronDown size={18} />
                    </summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
