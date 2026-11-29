import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  CircleDashed,
  Clock3,
  FileCheck2,
  LoaderCircle,
  PauseCircle,
  XCircle,
} from 'lucide-react'

export async function api(
  path,
  { body, method = 'GET', requestKey, key = sessionStorage.getItem('workspaceKey'), signal } = {},
) {
  const res = await fetch('/api' + path, {
    method,
    signal,
    headers: {
      ...(requestKey ? { 'Idempotency-Key': requestKey } : {}),
      Authorization: 'Bearer ' + (key || ''),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 && key === sessionStorage.getItem('workspaceKey'))
      window.dispatchEvent(new Event('sessionExpired'))
    throw new Error(
      data.issues?.map((i) => i.field + ' · ' + i.message).join(' / ') ||
        data.error ||
        'The server could not complete this request.',
    )
  }
  return data
}
export function navigate(path) {
  if (location.pathname !== path) history.pushState({}, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
  window.scrollTo(0, 0)
}
export function Link({ href, children, ...rest }) {
  return (
    <a
      href={href}
      {...rest}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
          e.preventDefault()
          navigate(href)
        }
      }}
    >
      {children}
    </a>
  )
}
export const active = (s) => ['queued', 'running'].includes(s)
export function useLoad(load, deps, interval) {
  const [result, set] = useState({ data: null, error: '', loading: true })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let closed = false,
      timer
    const ctrl = new AbortController()
    set({ data: null, error: '', loading: true })
    async function tick() {
      let again = true
      try {
        const data = await load(ctrl.signal)
        if (closed) return
        set({ data, error: '', loading: false })
        again = !data?.status || active(data.status)
      } catch (e) {
        if (closed) return
        set((old) => ({ ...old, loading: false, error: e.message }))
      }
      if (interval && again) timer = setTimeout(tick, interval)
    }
    tick()
    return () => {
      closed = true
      ctrl.abort()
      clearTimeout(timer)
    }
  }, [...deps, version])
  return {
    ...result,
    reload: () => setVersion((v) => v + 1),
    replace: (data) => set({ data, loading: false, error: '' }),
  }
}
export function ErrorBox({ message, retry }) {
  return message ? (
    <div className="alert" role="alert">
      <AlertCircle size={18} />
      <span>{message}</span>
      {retry && <button onClick={retry}>Retry</button>}
    </div>
  ) : null
}
export const fmtDate = (d) =>
  new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
export const labels = {
  queued: 'Queued',
  running: 'Researching',
  pending: 'Needs review',
  approved: 'Approved',
  stopped: 'Insufficient evidence',
  failed: 'Failed',
  interrupted: 'Interrupted',
  completed: 'Complete',
}
const icons = {
  queued: Clock3,
  running: LoaderCircle,
  pending: FileCheck2,
  approved: CheckCircle2,
  stopped: PauseCircle,
  failed: XCircle,
  interrupted: AlertCircle,
}
export function Status({ run }) {
  const s = run.status === 'completed' ? run.reviewStatus : run.status
  const I = icons[s] || CircleDashed
  return (
    <span className={'status ' + s}>
      <I size={14} />
      {labels[s] || s}
    </span>
  )
}
