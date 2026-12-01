import React, { useState } from 'react'
import {
  Activity,
  BookOpen,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardPenLine,
  FileSearch,
  Globe2,
  Layers3,
  LockKeyhole,
  Plus,
  PauseCircle,
  AlertCircle,
  Radar,
  SquarePen,
} from 'lucide-react'
import { api, ErrorBox, fmtDate, Link, Status, useLoad } from './shared.jsx'

function SignalMap() {
  return (
    <div className="signal-map" aria-hidden="true">
      <div className="orbit one" />
      <div className="orbit two" />
      <div className="orbit three" />
      <div className="scan-line" />
      <div className="map-core">
        <Radar size={42} />
      </div>
      <div className="sat a">
        <Globe2 />
      </div>
      <div className="sat b">
        <BookOpen />
      </div>
      <div className="sat c">
        <SquarePen />
      </div>
      <i className="star s1" />
      <i className="star s2" />
      <i className="star s3" />
    </div>
  )
}
const tiles = [
  ['total', 'Total runs', Layers3, 'blue'],
  ['active', 'In progress', Activity, 'violet'],
  ['pending', 'Needs review', ClipboardPenLine, 'amber'],
  ['approved', 'Approved', CheckCheck, 'green'],
  ['stopped', 'Insufficient evidence', PauseCircle, 'amber'],
  ['disrupted', 'Failed or interrupted', AlertCircle, 'violet'],
]
export default function Dashboard({ unlocked, unlock }) {
  const [page, setPage] = useState(1)
  const state = useLoad(
    async (signal) => {
      if (!unlocked) return null
      const [stats, list] = await Promise.all([
        api('/stats', { signal }),
        api('/runs?page=' + page, { signal }),
      ])
      return { stats: { ...stats, disrupted: stats.failed + stats.interrupted }, ...list }
    },
    [page, unlocked],
    unlocked ? 6000 : 0,
  )
  const data = state.data
  return (
    <>
      <header className="page-title">
        <div>
          <p className="eyebrow">
            <span />
            Workspace overview
          </p>
          <h1>Research dashboard</h1>
          <p>Track prospect research and review your outreach drafts.</p>
        </div>
      </header>
      <section className="metrics" aria-label="Run statistics">
        {tiles.map(([key, label, I, color]) => (
          <div className="metric" key={key}>
            <div className={'metric-icon ' + color}>
              <I size={20} />
            </div>
            <span>{label}</span>
            <strong>{data?.stats[key] ?? '—'}</strong>
            {key === 'disrupted' && data && (
              <small>{data.stats.failed} failed · {data.stats.interrupted} interrupted</small>
            )}
          </div>
        ))}
      </section>
      <section className="research-banner">
        <div className="banner-text">
          <div className="banner-kicker">
            <Radar size={16} />
            Prospect research
          </div>
          <h2>Build an evidence-backed draft</h2>
          <p>Find a company signal, check its source, and turn it into a personal introduction.</p>
          <Link className="btn banner-btn" href="/new">
            <Plus size={17} />
            New research run
          </Link>
        </div>
        <SignalMap />
      </section>
      <section className="panel runs-panel">
        <div className="panel-heading">
          <div className="heading-icon">
            <Layers3 size={20} />
          </div>
          <div>
            <h2>Research runs</h2>
            <p>Prospect activity and review status</p>
          </div>
          {data && <span className="count">{data.total} total</span>}
        </div>
        <ErrorBox message={state.error} retry={state.reload} />
        {data?.runs.length > 0 ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Prospect</th>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.runs.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <Link href={'/runs/' + r._id} className="prospect-link">
                        <span className="avatar">
                          {r.prospect.name
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((x) => x[0])
                            .join('')}
                        </span>
                        <span>
                          <b>{r.prospect.name}</b>
                          <small>{r.prospect.title}</small>
                        </span>
                      </Link>
                    </td>
                    <td>{r.prospect.company}</td>
                    <td>
                      <Status run={r} />
                    </td>
                    <td>{fmtDate(r.createdAt)}</td>
                    <td>
                      <Link aria-label={'Open research for ' + r.prospect.name} href={'/runs/' + r._id}>
                        <ChevronRight size={18} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <div className="empty-icon">{unlocked ? <FileSearch /> : <LockKeyhole />}</div>
            <h3>
              {!unlocked
                ? 'Unlock your research workspace'
                : state.loading
                  ? 'Loading research runs…'
                  : state.error
                    ? 'Runs are unavailable'
                    : 'Your first run starts here'}
            </h3>
            <p>
              {!unlocked
                ? 'Enter the demo access key to view runs and review drafts.'
                : !state.loading && !state.error
                  ? 'Add a prospect to start researching public evidence.'
                  : ''}
            </p>
            {!unlocked ? (
              <button className="btn secondary" onClick={unlock}>
                <LockKeyhole size={15} />
                Unlock workspace
              </button>
            ) : (
              data && (
                <Link className="text-link" href="/new">
                  <Plus size={15} />
                  Create a run
                </Link>
              )
            )}
          </div>
        )}
        {data && data.total > data.pageSize && (
          <div className="pagination">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft size={16} />
              Previous
            </button>
            <span>
              Page {page} of {Math.ceil(data.total / data.pageSize)}
            </span>
            <button disabled={page * data.pageSize >= data.total} onClick={() => setPage(page + 1)}>
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </section>
    </>
  )
}
