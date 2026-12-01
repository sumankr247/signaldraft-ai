import express from 'express'
import rateLimit from 'express-rate-limit'
import mongoose from 'mongoose'
import { createHash, timingSafeEqual } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { ResearchRun } from './model.js'
import { prospectInput, listInput, editInput, approveInput } from './validation.js'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const statusGroups = {
  active: { $in: ['$status', ['queued', 'running']] },
  pending: { $and: [{ $eq: ['$status', 'completed'] }, { $eq: ['$reviewStatus', 'pending'] }] },
  approved: { $and: [{ $eq: ['$status', 'completed'] }, { $eq: ['$reviewStatus', 'approved'] }] },
  stopped: { $eq: ['$status', 'stopped'] },
  failed: { $eq: ['$status', 'failed'] },
  interrupted: { $eq: ['$status', 'interrupted'] },
}
const digest = (text) => createHash('sha256').update(text).digest()
const limit = (windowMs, max) =>
  rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Request limit reached. Try again after the window resets.' },
  })
export function createApp(config, workflow) {
  const app = express()
  app.disable('x-powered-by')
  if (process.env.RENDER === 'true') app.set('trust proxy', 1)
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    })
    next()
  })
  app.get('/api/health', (_req, res) => {
    const ready = mongoose.connection.readyState === 1
    const revision = process.env.RENDER_GIT_COMMIT || ''
    res.set('Cache-Control', 'no-store')
    if (/^[a-f0-9]{40}$/i.test(revision)) res.set('X-SignalDraft-Revision', revision)
    res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' })
  })
  app.use(
    '/api',
    limit(60000, 180),
    (req, res, next) => {
      res.set('Cache-Control', 'no-store')
      const token = req.get('authorization') || ''
      if (!timingSafeEqual(digest(token), digest('Bearer ' + config.DEMO_ACCESS_KEY)))
        return res.status(401).json({ error: 'Enter a valid workspace access key.' })
      next()
    },
    express.json({ limit: '12kb' }),
  )
  app.post('/api/runs', limit(600000, 10), async (req, res) => {
    const requestKey = z.uuid().optional().parse(req.get('Idempotency-Key'))
    const result = await workflow.enqueue(prospectInput.parse(req.body), requestKey)
    res
      .status(202)
      .location('/api/runs/' + result.id)
      .json(result)
  })
  app.get('/api/runs', async (req, res) => {
    const { page } = listInput.parse(req.query)
    const pageSize = 10
    const [runs, total] = await Promise.all([
      ResearchRun.find(
        {},
        'prospect.name prospect.title prospect.company status reviewStatus createdAt durationMs selectedSignal.score',
      )
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      ResearchRun.countDocuments(),
    ])
    res.json({ runs, total, page, pageSize })
  })
  app.get('/api/stats', async (_req, res) => {
    const [row] = await ResearchRun.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          ...Object.fromEntries(
            Object.entries(statusGroups).map(([key, condition]) => [key, { $sum: { $cond: [condition, 1, 0] } }]),
          ),
        },
      },
      { $unset: '_id' },
    ])
    res.json(row || { total: 0, ...Object.fromEntries(Object.keys(statusGroups).map((key) => [key, 0])) })
  })
  app.param('id', (req, res, next, id) =>
    /^[a-f0-9]{24}$/i.test(id) ? next() : res.status(400).json({ error: 'Invalid research run ID.' }),
  )
  app.get('/api/runs/:id', async (req, res) => {
    const run = await ResearchRun.findById(req.params.id).lean()
    if (!run) return res.status(404).json({ error: 'Research run not found.' })
    res.json(run)
  })
  async function review(req, res, approve) {
    const input = (approve ? approveInput : editInput).parse(req.body)
    const time = new Date()
    const fields = approve
      ? { reviewStatus: 'approved', 'draft.approvedAt': time }
      : {
          reviewStatus: 'pending',
          'draft.subject': input.subject,
          'draft.body': input.body,
          'draft.approvedAt': null,
        }
    const filter = { _id: req.params.id, status: 'completed', 'draft.revision': input.revision }
    if (approve) filter.reviewStatus = 'pending'
    const updated = await ResearchRun.findOneAndUpdate(
      filter,
      { $set: fields, $inc: { 'draft.revision': 1 } },
      { new: true },
    ).lean()
    if (updated) return res.json(updated)
    if (!(await ResearchRun.exists({ _id: req.params.id })))
      return res.status(404).json({ error: 'Research run not found.' })
    res
      .status(409)
      .json({ error: 'The draft has changed or is unavailable. Reload the run before reviewing.' })
  }
  app.patch('/api/runs/:id/draft', (req, res) => review(req, res, false))
  app.post('/api/runs/:id/approve', (req, res) => review(req, res, true))
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }))
  app.use(express.static(dist))
  app.get(['/', '/new', '/runs/:id'], (_req, res) => res.sendFile(dist + 'index.html'))
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error instanceof z.ZodError)
      return res
        .status(400)
        .json({
          error: 'Check your input.',
          issues: error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
        })
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large')
      return res.status(error.status).json({ error: 'Invalid or oversized JSON body.' })
    if (error.code === 'key_conflict') return res.status(409).json({ error: error.message })
    if (error.code === 'busy') return res.status(503).json({ error: error.message })
    console.error('Request failed', req.method, error.name)
    res.status(500).json({ error: 'The request could not be completed. Please try again.' })
  })
  return app
}
