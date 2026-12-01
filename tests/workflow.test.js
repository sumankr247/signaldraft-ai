/* HTTP + real MongoDB integration tests. Only the remote provider transport is mocked. */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import mongoose from 'mongoose'
import { createApp } from '../server/app.js'
import { createWorkflow, interruptRuns } from '../server/services/workflowService.js'
import { ResearchRun, stageNames } from '../server/model.js'
import { fixtureFetch, prospect, draft } from './fixtures.js'

const config = {
  DEMO_ACCESS_KEY: 'test-only-workspace-key',
  TAVILY_API_KEY: 'fixture',
  OPENAI_API_KEY: 'fixture',
  LLM_PROVIDER: 'openai',
  LLM_BASE_URL: 'https://api.openai.com/v1',
  LLM_MODEL: 'fixture-model',
}
const suite = test.describe
suite(
  'real MongoDB and HTTP with labelled provider fixtures',
  { skip: !process.env.TEST_MONGODB_URI && 'Set TEST_MONGODB_URI for database integration tests.' },
  () => {
    let base, server, workflow, mode, requests
    before(async () => {
      const dbName = 'signaldraft_test_' + randomUUID().replaceAll('-', '')
      await mongoose.connect(process.env.TEST_MONGODB_URI, { dbName, serverSelectionTimeoutMS: 5000 })
      await ResearchRun.init()
      workflow = createWorkflow(config, { fetcher: (...args) => fixtureFetch(mode, requests)(...args) })
      server = createApp(config, workflow).listen(0, '127.0.0.1')
      await new Promise((resolve) => server.once('listening', resolve))
      base = 'http://127.0.0.1:' + server.address().port + '/api'
    })
    after(async () => {
      if (server) await new Promise((resolve) => server.close(resolve))
      if (workflow) await workflow.close()
      if (mongoose.connection.readyState === 1) {
        // Only the uniquely named database created above belongs to this test.
        assert.match(mongoose.connection.name, /^signaldraft_test_[a-f0-9]{32}$/)
        await mongoose.connection.dropDatabase()
      }
      await mongoose.disconnect()
    })
    const request = async (path, method = 'GET', body, key = config.DEMO_ACCESS_KEY) => {
      const res = await fetch(base + path, {
        method,
        headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      })
      return { status: res.status, data: await res.json() }
    }
    async function run(scenario) {
      mode = scenario
      requests = []
      const queued = await request('/runs', 'POST', prospect)
      assert.equal(queued.status, 202)
      assert.equal(queued.data.status, 'queued')
      for (let i = 0; i < 120; i++) {
        const result = await request('/runs/' + queued.data.id)
        if (!['queued', 'running'].includes(result.data.status)) return result.data
        await pause(25)
      }
      assert.fail('Run did not reach terminal state.')
    }
    test('health, authentication, invalid bodies, unknown run and invalid IDs', async () => {
      assert.equal((await request('/health', 'GET', null, '')).status, 200)
      assert.deepEqual((await request('/stats')).data, {
        total: 0, active: 0, pending: 0, approved: 0, stopped: 0, failed: 0, interrupted: 0,
      })
      assert.equal((await request('/runs', 'GET', null, '')).status, 401)
      assert.equal((await request('/runs', 'POST', { name: 'X' })).status, 400)
      assert.equal((await request('/runs/nope')).status, 400)
      assert.equal((await request('/runs/' + new mongoose.Types.ObjectId())).status, 404)
      assert.equal((await request('/runs?page=-2')).status, 400)
    })
    test('research through review, concurrent revisions, reapproval and metrics', async () => {
      const r = await run('success')
      assert.equal(r.status, 'completed', JSON.stringify(r.errors))
      assert.equal(r.stages.length, 6)
      assert.ok(r.stages.every((s) => s.status === 'completed' && s.finishedAt && s.startedAt))
      assert.equal(r.sources.length, 1)
      assert.equal(r.queries.length, 4)
      assert.equal(r.selectedSignal.sourceId, r.sources[0].id)
      assert.deepEqual(r.draft.sourceIds, [r.sources[0].id])
      assert.equal(requests.length, 6)
      assert.equal(r.metadata.providerCalls.length, 6)
      assert.ok(!('owner' in r))
      assert.ok(r.durationMs >= 0)
      const path = '/runs/' + r._id
      const edits = await Promise.all(
        [1, 2].map((n) =>
          request(path + '/draft', 'PATCH', { ...draft, subject: 'Edited ' + n, revision: 0 }),
        ),
      )
      assert.deepEqual(edits.map((e) => e.status).sort(), [200, 409])
      assert.equal((await request(path + '/approve', 'POST', { revision: 0 })).status, 409)
      const ok = await request(path + '/approve', 'POST', { revision: 1 })
      assert.equal(ok.data.reviewStatus, 'approved')
      assert.ok(ok.data.draft.approvedAt)
      assert.equal((await request('/stats')).data.approved, 1)
      assert.equal(
        (await request(path + '/draft', 'PATCH', { ...draft, revision: 2 })).data.reviewStatus,
        'pending',
      )
      assert.ok((await request('/runs')).data.runs.some((x) => x._id === r._id))
    })
    for (const [scenario, status, stage] of [
      ['empty', 'stopped', 'search'],
      ['ambiguous', 'stopped', 'rank'],
      ['badQuote', 'stopped', 'rank'],
      ['denied', 'failed', 'search'],
      ['malformed', 'failed', 'draft'],
    ]) {
      test(scenario + ' produces an explained terminal run without a usable draft', async () => {
        const r = await run(scenario)
        assert.equal(r.status, status)
        assert.ok(r.reason)
        assert.ok(!r.draft)
        assert.ok(r.stages.find((s) => s.name === stage).finishedAt)
        assert.ok(r.stages.every((s) => !['running', 'pending'].includes(s.status)))
        if (scenario !== 'malformed')
          assert.ok(
            !requests.some((c) => c.payload.response_format?.json_schema.name === 'outreach_email'),
          )
      })
    }
    test('expired worker leases mark stages interrupted while live workers retain ownership', async () => {
      const stages = stageNames.map((name, i) => ({ name, status: i === 0 ? 'running' : 'pending' }))
      const [expired, live] = await ResearchRun.create([
        { prospect, stages, status: 'running', leaseUntil: new Date(0) },
        { prospect, stages, status: 'running', leaseUntil: new Date(Date.now() + 90000) },
      ])
      await interruptRuns({ leaseUntil: { $lte: new Date() } })
      const stopped = await ResearchRun.findById(expired._id).lean()
      assert.equal(stopped.status, 'interrupted')
      assert.equal(stopped.stages[0].status, 'failed')
      assert.equal(stopped.stages[1].status, 'skipped')
      assert.ok(stopped.durationMs >= 0)
      assert.equal((await ResearchRun.findById(live._id)).status, 'running')
      assert.deepEqual((await request('/stats')).data, {
        total: 8, active: 1, pending: 1, approved: 0, stopped: 3, failed: 2, interrupted: 1,
      })
    })
    test('concurrent create retries reuse one persistent run and reject a changed brief', async () => {
      mode = 'empty'
      requests = []
      const key = randomUUID()
      const created = await Promise.all([
        workflow.enqueue(prospect, key),
        workflow.enqueue(prospect, key),
      ])
      assert.equal(String(created[0].id), String(created[1].id))
      assert.equal(await ResearchRun.countDocuments({ requestKey: key }), 1)
      await assert.rejects(
        workflow.enqueue({ ...prospect, title: 'Another role' }, key),
        /another prospect brief/,
      )
      for (let i = 0; i < 50; i++) {
        if ((await ResearchRun.findById(created[0].id)).status === 'stopped') break
        await pause(20)
      }
      assert.equal((await ResearchRun.findById(created[0].id)).status, 'stopped')
    })
    test('missing provider configuration fails explicitly and makes zero transport calls', async () => {
      const saved = config.TAVILY_API_KEY
      try {
        config.TAVILY_API_KEY = ''
        const r = await run('success')
        assert.equal(r.status, 'failed')
        assert.equal(r.errors[0].code, 'missing_configuration')
        assert.equal(requests.length, 0)
      } finally {
        config.TAVILY_API_KEY = saved
      }
    })
    test('one official identity fallback preserves the original business source and score', async () => {
      const r = await run('identityFallback')
      assert.equal(r.status, 'completed', r.reason)
      assert.equal(r.queries.length, 5)
      assert.deepEqual(requests.filter(c => c.payload.include_raw_content).map(c => c.payload.include_domains), [['fixture.example']])
      assert.equal(r.identity.references.length, 1)
      assert.ok(r.identitySources[0].content.includes(r.identity.evidence.quote))
      assert.ok(r.sources[0].content.includes(r.selectedSignal.quote))
      assert.equal(r.identitySources[0].id, r.sources[0].id)
      assert.equal(r.metadata.providerCalls.filter(c => c.stage === 'verify').length, 2)
    })
    test('create endpoint enforces the per-IP research request budget', async () => {
      let status
      for (let i = 0; i < 11; i++) {
        status = (await request('/runs', 'POST', {})).status
        if (status === 429) break
      }
      assert.equal(status, 429)
    })
  },
)
