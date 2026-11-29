import React, { useRef, useState } from 'react'
import { Building2, Check, FilePenLine, Radar, ShieldCheck, UserRound } from 'lucide-react'
import { api, ErrorBox, navigate } from './shared.jsx'

export default function NewRun({ unlocked, unlock }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const submission = useRef(null)
  async function submit(e) {
    e.preventDefault()
    if (!unlocked) {
      unlock()
      return
    }
    const input = Object.fromEntries(new FormData(e.currentTarget))
    const brief = JSON.stringify(input)
    if (submission.current?.brief !== brief) submission.current = { brief, key: crypto.randomUUID() }
    setBusy(true)
    setError('')
    try {
      const { id } = await api('/runs', {
        method: 'POST',
        body: input,
        requestKey: submission.current.key,
      })
      navigate('/runs/' + id)
    } catch (e) {
      setBusy(false)
      setError(e.message)
    }
  }
  return (
    <>
      <header className="page-title">
        <div>
          <p className="eyebrow">
            <span />
            Research intake
          </p>
          <h1>New research run</h1>
          <p>Tell us who you’re reaching out to and what you offer.</p>
        </div>
      </header>
      <div className="columns">
        <form className="panel form-panel" onSubmit={submit}>
          <div className="section-label">
            <UserRound />
            Prospect details
          </div>
          <div className="fields">
            <label>
              Prospect name
              <input
                required
                name="name"
                minLength="2"
                maxLength="100"
                placeholder="Full name"
                autoComplete="off"
              />
            </label>
            <label>
              Job title
              <input
                required
                name="title"
                minLength="2"
                maxLength="120"
                placeholder="Role at the company"
              />
            </label>
          </div>
          <div className="section-label">
            <Building2 />
            Company details
          </div>
          <div className="fields">
            <label>
              Company name
              <input required name="company" minLength="2" maxLength="120" placeholder="Company name" />
            </label>
            <label>
              Company website
              <input
                required
                name="website"
                type="url"
                maxLength="500"
                placeholder="https://company.com"
              />
            </label>
          </div>
          <div className="section-label">
            <FilePenLine />
            Your offer
          </div>
          <label>
            Product or service
            <textarea
              required
              name="product"
              minLength="10"
              maxLength="800"
              rows="4"
              placeholder="Describe the product, who it helps, and the problem it solves."
            />
          </label>
          <ErrorBox message={error} />
          <div className="form-actions">
            <button disabled={busy} className="btn primary">
              <Radar size={17} />
              {busy ? 'Creating run…' : unlocked ? 'Start research' : 'Unlock to start research'}
            </button>
          </div>
        </form>
        <aside className="panel policy">
          <div className="policy-icon">
            <ShieldCheck />
          </div>
          <h2>Evidence standard</h2>
          <p>Every draft needs a verified source and a confirmed prospect identity.</p>
          <h3>Signal scoring</h3>
          {[
            ['Product relevance', 35],
            ['Prospect role', 25],
            ['Source credibility', 25],
            ['Recency', 15],
          ].map(([label, n]) => (
            <div className="weight" key={label}>
              <span>{label}</span>
              <b>{n}%</b>
            </div>
          ))}
          <div className="policy-foot">
            <Check size={16} />
            Minimum score of 70/100
          </div>
        </aside>
      </div>
    </>
  )
}
