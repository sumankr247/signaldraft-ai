import React, { useEffect, useRef, useState } from 'react'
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
import { requestJson } from './request.js'

export async function api(
  path,
  { body, method = 'GET', requestKey, key = sessionStorage.getItem('workspaceKey'), signal } = {},
) {
  try {
    return await requestJson('/api' + path, {
      method,
      signal,
      headers: {
        ...(requestKey ? { 'Idempotency-Key': requestKey } : {}),
        Authorization: 'Bearer ' + (key || ''),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (error) {
    if (error.status === 401 && key === sessionStorage.getItem('workspaceKey'))
      window.dispatchEvent(new Event('sessionExpired'))
    throw error
  }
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
  const retry = useRef(null)
  useEffect(() => {
    let closed = false, inFlight = false, timer, failures = 0
    const ctrl = new AbortController()
    set({ data: null, error: '', loading: true })
    async function tick() {
      if (inFlight || closed) return
      clearTimeout(timer)
      inFlight = true
      try {
        const data = await load(ctrl.signal)
        if (closed) return
        failures = 0
        set({ data, error: '', loading: false })
        if (interval && (!data?.status || active(data.status))) timer = setTimeout(tick, interval)
      } catch (error) {
        if (closed) return
        const retrying = interval && error.retryable
        set((old) => ({
          ...old,
          loading: false,
          error: [
            error.message,
            old.data && 'Showing the last loaded results.',
            retrying && 'Retrying automatically.',
          ].filter(Boolean).join(' '),
        }))
        if (retrying) {
          failures += 1
          timer = setTimeout(tick, Math.min(30000, interval * 2 ** Math.min(failures, 4)))
        }
      } finally {
        inFlight = false
      }
    }
    retry.current = tick
    tick()
    return () => {
      closed = true
      ctrl.abort()
      clearTimeout(timer)
      retry.current = null
    }
  }, deps)
  return {
    ...result,
    reload: () => retry.current?.(),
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
