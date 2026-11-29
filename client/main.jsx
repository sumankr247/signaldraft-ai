import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  ChevronRight,
  FlaskConical,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react'
import Dashboard from './Dashboard.jsx'
import NewRun from './NewRun.jsx'
import RunDetail from './RunDetail.jsx'
import { api, ErrorBox, Link } from './shared.jsx'
import './style.css'

function Modal({ title, close, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} className="modal" aria-labelledby="dialog-title">
      <div className="modal-head">
        <h2 id="dialog-title">{title}</h2>
        <button aria-label="Close dialog" onClick={close}>
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
function Access({ success }) {
  const [key, setKey] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError('')
        try {
          await api('/stats', { key })
          sessionStorage.setItem('workspaceKey', key)
          success()
        } catch (e) {
          setError(e.message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <p>Use the demo key supplied by the workspace owner.</p>
      <label>
        Workspace access key
        <input
          autoFocus
          type="password"
          required
          value={key}
          onChange={(e) => setKey(e.target.value)}
          autoComplete="current-password"
        />
      </label>
      <ErrorBox message={error} />
      <button className="btn primary" disabled={busy}>
        <LockKeyhole size={16} />
        {busy ? 'Checking key…' : 'Unlock workspace'}
      </button>
    </form>
  )
}
function App() {
  const [path, setPath] = useState(location.pathname),
    [unlocked, setUnlocked] = useState(Boolean(sessionStorage.getItem('workspaceKey')))
  const [modal, setModal] = useState(''),
    [mobile, setMobile] = useState(false)
  useEffect(() => {
    const nav = () => {
      setPath(location.pathname)
      setMobile(false)
    }
    const expired = () => {
      sessionStorage.removeItem('workspaceKey')
      setUnlocked(false)
      setModal('access')
    }
    window.addEventListener('popstate', nav)
    window.addEventListener('sessionExpired', expired)
    return () => {
      window.removeEventListener('popstate', nav)
      window.removeEventListener('sessionExpired', expired)
    }
  }, [])
  const isNew = path === '/new',
    id = path.match(/^\/runs\/([^/]+)\/?$/)?.[1],
    title = isNew ? 'New research run' : id ? 'Research run' : 'Dashboard'
  useEffect(() => {
    document.title = title + ' · SignalDraft AI'
  }, [title])
  const props = { unlocked, unlock: () => setModal('access') }
  return (
    <div className="shell">
      <a className="skip" href="#main">
        Skip to content
      </a>
      {mobile && (
        <button className="backdrop" aria-label="Close navigation" onClick={() => setMobile(false)} />
      )}
      <aside className={'sidebar ' + (mobile ? 'open' : '')}>
        <Link href="/" className="brand">
          <img src="/mark.svg" alt="" />
          SignalDraft <em>AI</em>
        </Link>
        <div className="sidebar-line" />
        <div className="nav-label">Workspace</div>
        <nav>
          <Link
            href="/"
            className={path === '/' ? 'navitem current' : 'navitem'}
            aria-current={path === '/' ? 'page' : undefined}
          >
            <LayoutDashboard />
            Dashboard
          </Link>
          <Link
            href="/new"
            className={isNew ? 'navitem current' : 'navitem'}
            aria-current={isNew ? 'page' : undefined}
          >
            <Plus />
            New research run
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <button
            className="method"
            onClick={() => {
              setMobile(false)
              setModal('method')
            }}
          >
            <BookOpen size={17} />
            Research methodology
          </button>
          <button
            className="workspace"
            onClick={() => {
              if (unlocked) {
                sessionStorage.removeItem('workspaceKey')
                setUnlocked(false)
              } else setModal('access')
              setMobile(false)
            }}
            aria-label={unlocked ? 'Lock workspace' : 'Unlock workspace'}
          >
            <span className="workspace-icon">
              <FlaskConical size={20} />
            </span>
            <span>
              <b>Demo workspace</b>
              <small>{unlocked ? 'Lock workspace' : 'Protected access'}</small>
            </span>
            {unlocked ? <LogOut size={15} /> : <LockKeyhole size={15} />}
          </button>
        </div>
      </aside>
      <div className="main-wrap">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobile(true)} aria-label="Open navigation">
            <Menu />
          </button>
          <div className="crumb">
            <LayoutDashboard size={16} />
            Workspace
            <ChevronRight size={14} />
            <b>{title}</b>
          </div>
          <span className="access-badge">
            <ShieldCheck size={15} />
            Private workspace
          </span>
        </header>
        <main id="main" className="content">
          {isNew ? (
            <NewRun {...props} />
          ) : id ? (
            <RunDetail key={id} id={id} {...props} />
          ) : (
            <Dashboard {...props} />
          )}
        </main>
      </div>
      {modal && (
        <Modal
          title={modal === 'access' ? 'Unlock workspace' : 'Research methodology'}
          close={() => setModal('')}
        >
          {modal === 'access' ? (
            <Access
              success={() => {
                setUnlocked(true)
                setModal('')
              }}
            />
          ) : (
            <>
              <p>
                Each run searches public sources and verifies the prospect’s company association and the
                text of each cited passage.
              </p>
              <h3>Weighted signal score</h3>
              {[
                ['Product relevance', 35],
                ['Role relevance', 25],
                ['Source credibility', 25],
                ['Recency', 15],
              ].map(([k, v]) => (
                <div className="weight" key={k}>
                  <span>{k}</span>
                  <b>{v}%</b>
                </div>
              ))}
              <p>
                A draft requires at least 70/100. Conflicting identity or unsupported quotes rule out a
                signal. Unknown dates earn zero recency points. Future dates and sources older than 365
                days are ineligible.
              </p>
            </>
          )}
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
