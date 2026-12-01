import React, { useState } from 'react'
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clipboard,
  Clock3,
  ExternalLink,
  FilePenLine,
  ListChecks,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Save,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { active, api, ErrorBox, fmtDate, Link, Status, useLoad } from './shared.jsx'

const stages = {
  plan: 'Prepare search queries',
  search: 'Retrieve public sources',
  extract: 'Extract business signals',
  verify: 'Verify identity and evidence',
  rank: 'Rank eligible signals',
  draft: 'Write outreach draft',
}
const scoreWeights = { product: 35, role: 25, credibility: 25, recency: 15 }
const dateLabel = (value) => (value ? value.slice(0, 10) : 'Publication date unknown')
function Draft({ run, replace }) {
  const [subject, setSubject] = useState(run.draft.subject),
    [body, setBody] = useState(run.draft.body)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [note, setNote] = useState('')
  const dirty = subject !== run.draft.subject || body !== run.draft.body
  const approved = run.reviewStatus === 'approved'
  async function act(action) {
    setBusy(true)
    setError('')
    setNote('')
    try {
      if (action === 'copy') {
        const current = await api('/runs/' + run._id)
        if (current.reviewStatus !== 'approved' || current.draft?.revision !== run.draft.revision) {
          replace(current)
          setSubject(current.draft.subject)
          setBody(current.draft.body)
          throw new Error(
            'Another reviewer changed this draft. Review its current revision before copying.',
          )
        }
        await navigator.clipboard.writeText('Subject: ' + subject + '\n\n' + body)
        setNote('Approved email copied.')
        return
      }
      const save = action === 'save'
      const result = await api('/runs/' + run._id + (save ? '/draft' : '/approve'), {
        method: save ? 'PATCH' : 'POST',
        body: save ? { subject, body, revision: run.draft.revision } : { revision: run.draft.revision },
      })
      replace(result)
      setSubject(result.draft.subject)
      setBody(result.draft.body)
      setNote(save ? 'Changes saved.' : 'Draft approved.')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="panel block">
      <div className="block-heading">
        <FilePenLine />
        <h2>Outreach draft</h2>
        <Status run={run} />
      </div>
      <label>
        Subject
        <input
          maxLength="160"
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value)
            setNote('')
          }}
        />
      </label>
      <label>
        Email body
        <textarea
          rows="9"
          maxLength="3500"
          value={body}
          onChange={(e) => {
            setBody(e.target.value)
            setNote('')
          }}
        />
      </label>
      <div className="button-row">
        {dirty && (
          <button
            disabled={busy || !subject.trim() || !body.trim()}
            className="btn primary"
            onClick={() => act('save')}
          >
            <Save size={16} />
            Save changes
          </button>
        )}
        {!dirty && !approved && (
          <button disabled={busy} className="btn primary" onClick={() => act('approve')}>
            <Check size={16} />
            Approve draft
          </button>
        )}
        {approved && !dirty && (
          <button disabled={busy} className="btn primary" onClick={() => act('copy')}>
            <Clipboard size={16} />
            Copy email
          </button>
        )}
        {dirty && (
          <button
            className="btn secondary"
            disabled={busy}
            onClick={() => {
              setSubject(run.draft.subject)
              setBody(run.draft.body)
              setNote('')
            }}
          >
            Discard edits
          </button>
        )}
      </div>
      {note && (
        <p className="feedback" role="status">
          {note}
        </p>
      )}
      <ErrorBox message={error} />
    </section>
  )
}
function Evidence({ run }) {
  const signal = run.selectedSignal
  const source = run.sources.find((s) => s.id === signal?.sourceId)
  return (
    <>
      <section className="panel block">
        <div className="block-heading">
          <ShieldCheck />
          <h2>Selected signal</h2>
          {signal && <span className="score">{signal.score}/100</span>}
        </div>
        {signal ? (
          <>
            <p>
              Highest eligible score among {run.signals.length} candidate
              {run.signals.length === 1 ? '' : 's'}. Identity and evidence checks passed.
            </p>
            <h3>Observed fact</h3>
            {signal.fact !== signal.quote && <p>{signal.fact}</p>}
            <blockquote>{signal.quote}</blockquote>
            {source && (
              <a href={source.url} className="source-link" target="_blank" rel="noreferrer">
                {source.title || source.url}
                <ExternalLink size={14} />
              </a>
            )}
            <small>{dateLabel(signal.publicationDate)}</small>
            <h3>Inferred opportunity</h3>
            <p>{signal.opportunity}</p>
            <details>
              <summary>
                Weighted score breakdown
                <ChevronDown size={16} />
              </summary>
              {Object.entries(signal.components).map(([k, v]) => (
                <div className="weight" key={k}>
                  <span>
                    {k} · {scoreWeights[k]}%
                  </span>
                  <b>{Number((v * scoreWeights[k] / 100).toFixed(2))} pts</b>
                </div>
              ))}
            </details>
          </>
        ) : (
          <p>
            {active(run.status)
              ? 'The selected signal will appear after ranking.'
              : 'No signal was selected for drafting.'}
          </p>
        )}
      </section>
      {run.signals.length > 0 && (
        <section className="panel block">
          <div className="block-heading">
            <ListChecks />
            <h2>Candidate signals</h2>
          </div>
          {run.signals.map((s, i) => (
            <details key={i}>
              <summary>
                <span>
                  <small>{s.eligible ? 'Eligible' : 'Excluded'} · {s.score ?? '—'}/100 · {s.sourceId}</small>
                  {s.fact || 'Unusable evidence passage'}
                </span>
                <ChevronDown size={16} />
              </summary>
              <p>
                {s.eligible ? 'Passed the evidence, identity and score checks.' : 'Reasons for exclusion'}
              </p>
              {s.reasons?.map((r) => (
                <small key={r}>{r}</small>
              ))}
            </details>
          ))}
        </section>
      )}
      <section className="panel block">
        <div className="block-heading">
          <BookOpen />
          <h2>Source library</h2>
          <span className="count">{run.sources.length}</span>
        </div>
        {run.sources.length === 0 ? (
          <p>{active(run.status) ? 'Retrieved sources will appear here.' : 'No sources were retained for this run.'}</p>
        ) : (
          run.sources.map((s) => (
            <details key={s.id}>
              <summary>
                <span>{s.title || s.url}</span>
                <ChevronDown size={16} />
              </summary>
              <p className="source-id">
                {s.id} · {dateLabel(s.publicationDate)}
              </p>
              <p>{s.content}</p>
              <a className="source-link" target="_blank" rel="noreferrer" href={s.url}>
                Open original source
                <ExternalLink size={14} />
              </a>
            </details>
          ))
        )}
      </section>
    </>
  )
}
export default function RunDetail({ id, unlocked, unlock }) {
  const state = useLoad(
    (signal) => (unlocked ? api('/runs/' + id, { signal }) : Promise.resolve(null)),
    [id, unlocked],
    unlocked ? 2000 : 0,
  )
  const run = state.data
  if (!unlocked)
    return (
      <section className="panel empty">
        <LockKeyhole />
        <h2>Protected research run</h2>
        <button className="btn primary" onClick={unlock}>
          Unlock workspace
        </button>
      </section>
    )
  if (!run)
    return (
      <section className="panel block">
        <h1>Research run</h1>
        {state.error ? (
          <ErrorBox message={state.error} retry={state.reload} />
        ) : (
          <p role="status">Loading research…</p>
        )}
      </section>
    )
  return (
    <>
      <header className="page-title">
        <div>
          <p className="eyebrow">
            <span />
            Research run
          </p>
          <h1>{run.prospect.name}</h1>
          <p>
            {run.prospect.title} · {run.prospect.company}
          </p>
        </div>
        <Status run={run} />
      </header>
      <ErrorBox message={state.error} retry={state.reload} />
      {['stopped', 'failed', 'interrupted'].includes(run.status) && (
        <section className={'outcome ' + run.status} role="status">
          <h2>
            {run.status === 'stopped'
              ? 'Research stopped before drafting'
              : run.status === 'failed'
                ? 'Research could not finish'
                : 'Run interrupted'}
          </h2>
          <p>{run.reason}</p>
          <Link href="/new" className="text-link">
            <Plus size={15} />
            Start a new run
          </Link>
        </section>
      )}
      <div className="columns detail-columns">
        <div className="stack">
          {run.draft && run.status === 'completed' && <Draft run={run} replace={state.replace} />}
          <Evidence run={run} />
        </div>
        <aside className="stack">
          <section className="panel block">
            <div className="block-heading">
              <Clock3 />
              <h2>Run timeline</h2>
            </div>
            <ol className="timeline">
              {run.stages.map((s) => {
                const I =
                  s.status === 'completed'
                    ? CheckCircle2
                    : s.status === 'failed'
                      ? XCircle
                      : s.status === 'running'
                        ? LoaderCircle
                        : Circle
                return (
                  <li key={s.name} className={s.status}>
                    <I size={18} />
                    <div>
                      <b>{stages[s.name]}</b>
                      <small>
                        {s.status}
                        {s.finishedAt && s.startedAt
                          ? ' · ' +
                            ((new Date(s.finishedAt) - new Date(s.startedAt)) / 1000).toFixed(1) +
                            's'
                          : ''}
                      </small>
                    </div>
                  </li>
                )
              })}
            </ol>
            <small>
              Created {fmtDate(run.createdAt)}
              {run.durationMs != null ? ' · ' + (run.durationMs / 1000).toFixed(1) + 's total' : ''}
            </small>
          </section>
          <section className="panel block">
            <h2>Research brief</h2>
            <h3>Company website</h3>
            <a className="source-link" href={run.prospect.website} target="_blank" rel="noreferrer">
              {new URL(run.prospect.website).hostname}
              <ExternalLink size={14} />
            </a>
            <h3>Product or service</h3>
            <p>{run.prospect.product}</p>
            {run.identity && (
              <>
                <h3>Identity · {{
                  confirmed: 'Confirmed',
                  ambiguous: 'Conflicting or ambiguous evidence',
                  unconfirmed: 'Insufficient identity evidence',
                }[run.identity.status] || run.identity.status}</h3>
                <p>{run.identity.explanation}</p>
                {(run.identity.references?.length ? run.identity.references : [run.identity.evidence]).filter(Boolean).map((ref) => {
                  const source = [...(run.identitySources || []), ...run.sources].find(s => s.id === ref.sourceId)
                  return (
                    <div key={ref.sourceId + ref.quote}>
                      <blockquote>{ref.quote}</blockquote>
                      {source && <a className="source-link" href={source.url} target="_blank" rel="noreferrer">
                        {ref.sourceId} · {source.title || new URL(source.url).hostname}<ExternalLink size={14} />
                      </a>}
                    </div>
                  )
                })}
                {run.identitySources?.length > 0 && (
                  <details>
                    <summary>Employer-domain search excerpts <ChevronDown size={16} /></summary>
                    {run.identitySources.map(source => (
                      <div key={source.id}>
                        <a className="source-link" href={source.url} target="_blank" rel="noreferrer">
                          {source.title || source.url}<ExternalLink size={14} />
                        </a>
                        <blockquote className="identity-excerpt">{source.content}</blockquote>
                      </div>
                    ))}
                  </details>
                )}
              </>
            )}
            <details>
              <summary>
                Execution details
                <ChevronDown size={16} />
              </summary>
              <small>
                Model · {run.metadata.provider || 'openai'} / {run.metadata.model}
              </small>
              <small>Scoring policy · {run.metadata.policyVersion}</small>
              {run.queries.map((q) => (
                <p key={q}>{q}</p>
              ))}
              {run.metadata.providerCalls.map((c, i) => (
                <small key={i}>
                  {c.stage} · {c.provider} · {c.attempts} attempt(s) · {c.outcome}
                  {c.totalTokens != null ? ' · ' + c.totalTokens + ' tokens' : ''}
                </small>
              ))}
            </details>
          </section>
        </aside>
      </div>
    </>
  )
}
