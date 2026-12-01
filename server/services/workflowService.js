import { randomUUID } from 'node:crypto'
import { ResearchRun, stageNames, activeStatuses } from '../model.js'
import { makeQueries, research, identityQuery } from './researchService.js'
import { extractSignals, verify } from './signalService.js'
import { rankSignals } from './scoringService.js'
import { generateDraft } from './outreachService.js'
import { ServiceError } from './providers.js'

import { resolveIdentity } from './identityService.js'

const leaseMs = 90000
export async function interruptRuns(filter) {
  const now = new Date()
  return ResearchRun.updateMany({ ...filter, status: { $in: activeStatuses } }, [
    {
      $set: {
        status: 'interrupted',
        reason: 'The server stopped before this run finished. Start a new run to research again.',
        finishedAt: now,
        updatedAt: now,
        durationMs: { $subtract: [now, '$createdAt'] },
        errors: {
          $concatArrays: [
            '$errors',
            [{ stage: 'workflow', code: 'interrupted', message: 'Worker stopped.', at: now }],
          ],
        },
        stages: {
          $map: {
            input: '$stages',
            as: 's',
            in: {
              $switch: {
                branches: [
                  {
                    case: { $eq: ['$$s.status', 'running'] },
                    then: { $mergeObjects: ['$$s', { status: 'failed', finishedAt: now }] },
                  },
                  {
                    case: { $eq: ['$$s.status', 'pending'] },
                    then: { $mergeObjects: ['$$s', { status: 'skipped' }] },
                  },
                ],
                default: '$$s',
              },
            },
          },
        },
      },
    },
  ])
}
export function createWorkflow(config, { fetcher = fetch } = {}) {
  const owner = randomUUID(),
    pending = [],
    working = new Set()
  let reserved = 0,
    closing = false
  async function execute(run) {
    const { prospect, _id } = run
    const stages = run.stages.map((s) => s.toObject())
    const calls = [],
      ctx = { config, calls, fetcher }
    let index = 0
    const persist = async (fields) => {
      const result = await ResearchRun.updateOne(
        { _id, owner, status: { $in: activeStatuses } },
        {
          $set: {
            stages,
            'metadata.providerCalls': calls,
            ...fields,
          },
        },
      )
      if (!result.matchedCount) throw new Error('Lost run ownership')
    }
    const finish = async (status, reason, fields = {}) => {
      for (const stage of stages) if (stage.status === 'pending') stage.status = 'skipped'
      const finishedAt = new Date()
      await persist({ status, reason, finishedAt, durationMs: finishedAt - run.createdAt, ...fields })
    }
    async function stage(work, project) {
      const current = stages[index]
      current.startedAt = new Date()
      current.status = 'running'
      await persist({ status: 'running' })
      const value = await work()
      current.status = 'completed'
      current.finishedAt = new Date()
      await persist(project(value))
      index++
      return value
    }
    try {
      const queries = await stage(
        () => makeQueries(prospect),
        (queries) => ({ queries }),
      )
      const { sources } = await stage(
        () => research(queries, prospect, ctx),
        ({ sources, retrievedCount, uniqueCount }) => ({
          sources,
          'metadata.retrievedCount': retrievedCount,
          'metadata.uniqueCount': uniqueCount,
        }),
      )
      if (!sources.length)
        return await finish(
          'stopped',
          'Search returned no usable public passages. Check the company domain and use the prospect’s full published name and title.',
        )
      const extracted = await stage(
        () => extractSignals(prospect, sources, ctx),
        (value) => ({
          extraction: value,
          'metadata.extractedCount': value.signals.length,
        }),
      )
      const verified = await stage(
        async () => {
          const result = verify(prospect, sources, extracted)
          if (result.identity.status === 'confirmed') return result
          const query = identityQuery(prospect)
          await persist({ identity: result.identity, queries: [...queries, query] })
          const fallback = await research([query], prospect, ctx, true)
          const identitySources = fallback.sources.slice(0, 3)
          await persist({ identitySources })
          // Keep the original signal windows intact, including on repeat URLs.
          const reviewSources = [...identitySources, ...sources.filter(
            source => !identitySources.some(extra => extra.id === source.id),
          )].slice(0, 7)
          // A corroborated identity conflict remains a veto. A model-reported
          // ambiguity with no literal evidence can be reassessed with new sources.
          const unresolvedConflict = result.identity.status === 'ambiguous' && result.identity.evidence
          if (!unresolvedConflict && reviewSources.length) {
            result.identity = await resolveIdentity(prospect, reviewSources, ctx)
          }
          return result
        },
        (value) => value,
      )
      const ranked = await stage(
        () => rankSignals(verified.signals, sources, prospect, verified.identity),
        (signals) => ({ signals, selectedSignal: signals.find((s) => s.eligible) ?? null }),
      )
      if (verified.identity.status !== 'confirmed')
        return await finish(
          'stopped',
          verified.identity.explanation +
            ' Verify the full name, current title and official employer domain before retrying.',
        )
      const selected = ranked.find((s) => s.eligible)
      if (!selected) {
        const reason = ranked.length
          ? [...new Set(ranked.flatMap((s) => s.reasons))].join(' ')
          : 'No business development had supporting evidence.'
        return await finish(
          'stopped',
          reason +
            ' Check the current role and describe the specific business problem your product addresses.',
        )
      }
      await stage(
        () => generateDraft(prospect, selected, ctx),
        (value) => ({
          draft: { ...value, sourceIds: [selected.sourceId], revision: 0 },
        }),
      )
      await finish('completed', 'Draft ready for human review.', { reviewStatus: 'pending' })
    } catch (error) {
      const message =
        error instanceof ServiceError
          ? error.message
          : 'The workflow could not complete. Check server and database availability.'
      const failed = stages[Math.min(index, stages.length - 1)]
      failed.status = 'failed'
      failed.finishedAt = new Date()
      await finish('failed', message, {
        errors: [
          {
            stage: failed.name,
            code: error instanceof ServiceError ? error.code : 'workflow_failure',
            message,
            at: new Date(),
          },
        ],
      })
    }
  }
  function drain() {
    while (!closing && pending.length && working.size < 2) {
      const run = pending.shift(),
        id = String(run._id)
      working.add(id)
      execute(run)
        .catch(() => console.error('Run persistence failed', id))
        .finally(() => {
          working.delete(id)
          drain()
        })
    }
  }
  const timer = setInterval(async () => {
    try {
      const ids = [...working, ...pending.map((r) => r._id)]
      if (ids.length)
        await ResearchRun.updateMany(
          { _id: { $in: ids }, owner, status: { $in: activeStatuses } },
          { $set: { leaseUntil: new Date(Date.now() + leaseMs) } },
        )
      await interruptRuns({ leaseUntil: { $lte: new Date() } })
    } catch {
      console.error('Run lease maintenance could not reach MongoDB.')
    }
  }, 20000)
  timer.unref()
  async function previousRequest(requestKey, prospect) {
    const existing = await ResearchRun.findOne({ requestKey }, 'prospect status').lean()
    if (!existing) return null
    if (Object.entries(prospect).some(([field, value]) => existing.prospect[field] !== value)) {
      throw new ServiceError(
        'key_conflict',
        'This request key already belongs to another prospect brief.',
      )
    }
    return { id: existing._id, status: existing.status }
  }
  return {
    async enqueue(prospect, requestKey) {
      if (requestKey) {
        const existing = await previousRequest(requestKey, prospect)
        if (existing) return existing
      }
      if (closing || reserved + working.size + pending.length >= 8)
        throw new ServiceError('busy', 'The research queue is full or closing. Try again shortly.')
      reserved++
      try {
        const run = await ResearchRun.create({
          prospect,
          requestKey,
          owner,
          leaseUntil: new Date(Date.now() + leaseMs),
          stages: stageNames.map((name) => ({ name, status: 'pending' })),
          metadata: { provider: config.LLM_PROVIDER, model: config.LLM_MODEL, policyVersion: '1.0' },
        })
        pending.push(run)
        setImmediate(drain)
        return { id: run._id, status: run.status }
      } catch (error) {
        if (requestKey && error.code === 11000) return previousRequest(requestKey, prospect)
        throw error
      } finally {
        reserved--
      }
    },
    async close() {
      closing = true
      clearInterval(timer)
      await interruptRuns({ owner })
    },
  }
}
