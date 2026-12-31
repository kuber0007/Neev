import { Component } from 'react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './studio.css'
import App from './App.jsx'

class ErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main role="alert" className="mx-auto mt-24 max-w-md p-6">
        <h1 className="text-2xl font-bold">This page couldn’t load</h1>
        <p className="my-4">Check your connection and reload. Unsaved changes may be lost.</p>
        <button className="rounded-xl bg-slate-900 px-5 py-3 text-white" onClick={() => location.reload()}>
          Reload page
        </button>
      </main>
    )
  }
}
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
