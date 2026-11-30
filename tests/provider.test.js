/* Provider responses in this file are deterministic test fixtures. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { z } from 'zod'
import { readConfig } from '../server/config.js'
import { requestJson, retryDelay, structured } from '../server/services/providers.js'
import { selectSources } from '../server/services/researchService.js'
import { verify } from '../server/services/signalService.js'
import { generateDraft } from '../server/services/outreachService.js'
import { identity, prospect, source, signal } from './fixtures.js'

const base = { MONGODB_URI: 'mongodb://localhost/test', DEMO_ACCESS_KEY: 'unit-test-access-only' }
test('Groq is the default and does not need an OpenAI credential', () => {
  const cfg = readConfig({ ...base, GROQ_API_KEY: 'fixture' })
  assert.equal(cfg.LLM_PROVIDER, 'groq')
  assert.equal(cfg.LLM_MODEL, 'openai/gpt-oss-120b')
  assert.equal(cfg.OPENAI_API_KEY, undefined)
})
test('missing selected key and mismatched origins fail closed', () => {
  assert.throws(() => readConfig({ ...base, OPENAI_API_KEY: 'unused' }))
  assert.throws(() =>
    readConfig({ ...base, GROQ_API_KEY: 'fixture', LLM_BASE_URL: 'https://untrusted.example/v1' }),
  )
  assert.throws(() => readConfig({ ...base, GROQ_API_KEY: 'fixture', DEMO_ACCESS_KEY: '' }))
})
test('explicit OpenAI mode retains its previous model setting and endpoint', () => {
  const cfg = readConfig({
    ...base,
    LLM_PROVIDER: 'openai',
    OPENAI_API_KEY: 'fixture',
    OPENAI_MODEL: 'original-model',
  })
  assert.equal(cfg.LLM_MODEL, 'original-model')
  assert.equal(cfg.LLM_BASE_URL, 'https://api.openai.com/v1')
})
const response = (body) =>
  Response.json({
    model: 'openai/gpt-oss-120b',
    choices: [
      { finish_reason: 'stop', message: { reasoning: 'ignored', content: JSON.stringify(body) } },
    ],
    usage: { prompt_tokens: 40, completion_tokens: 20, total_tokens: 60 },
  })
const cfg = readConfig({ ...base, GROQ_API_KEY: 'fixture' })
test('Groq uses strict schema, stage cap and final content only; records measured usage', async () => {
  const calls = [],
    schema = z.strictObject({ ok: z.boolean() })
  const result = await structured({
    name: 'probe',
    schema,
    check: schema,
    config: cfg,
    calls,
    stage: 'draft',
    instruction: 'test',
    data: {},
    fetcher: async (url, opts) => {
      const body = JSON.parse(opts.body)
      assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions')
      assert.equal(opts.redirect, 'error')
      assert.equal(body.response_format.json_schema.strict, true)
      assert.equal(body.max_completion_tokens, 550)
      assert.equal(body.store, undefined)
      return response({ ok: true })
    },
  })
  assert.equal(result.ok, true)
  assert.equal(calls[0].totalTokens, 60)
  assert.equal(calls[0].model, cfg.LLM_MODEL)
})
test('malformed final content is rejected even with valid-looking reasoning', async () => {
  const schema = z.strictObject({ ok: z.boolean() })
  await assert.rejects(
    structured({
      name: 'probe',
      schema,
      check: schema,
      config: cfg,
      calls: [],
      stage: 'extract',
      data: {},
      instruction: 'test',
      fetcher: async () =>
        Response.json({
          choices: [
            { finish_reason: 'stop', message: { reasoning: '{"ok":true}', content: 'not JSON' } },
          ],
        }),
    }),
    /failed validation/,
  )
})
test('long Retry-After stops immediately; short, date and absent headers have bounded behaviour', async () => {
  assert.equal(retryDelay('1.5', 1), 1500)
  assert.equal(retryDelay(null, 2), 1200)
  assert.ok(retryDelay(new Date(Date.now() + 6000).toUTCString(), 1) > 4000)
  const calls = []
  await assert.rejects(
    requestJson({
      provider: 'Groq',
      url: 'https://fixture.example',
      key: 'fixture',
      calls,
      stage: 'extract',
      payload: {},
      fetcher: async () => new Response('{}', { status: 429, headers: { 'Retry-After': '65' } }),
    }),
    /65 seconds/,
  )
  assert.equal(calls[0].attempts, 1)
})
test('source budget retains identity, exact windows and collapses localized copies', () => {
  const qs = ['person', 'bio', 'news', 'product']
  const rows = Array.from({ length: 15 }, (_, i) => ({
    ...source,
    id: 's' + i,
    url: 'https://fixture.example/news/' + i,
    title: 'News ' + i,
    content: 'Procurement '.repeat(340),
    queries: [qs[3]],
  }))
  rows.push({ ...rows[0], id: 'locale', url: 'https://fixture.example/en-gb/news/0' })
  rows.push({ ...source, queries: [qs[0]] })
  const selected = selectSources(rows, prospect, qs)
  assert.equal(selected.length, 6)
  assert.equal(selected[0].id, source.id)
  for (const s of selected) {
    assert.ok(s.content.length <= 1150)
    assert.ok(rows.find((r) => r.id === s.id).content.includes(s.content))
  }
  assert.equal(
    selected.some((s) => s.id === 'locale'),
    false,
  )
})
test('a named event attendee or former officer cannot confirm a current role', () => {
  for (const quote of [
    'Join us with Alex Vale for our investor meeting.',
    'Alex Vale formerly served as Finance Director at Fixture Works.',
  ]) {
    const s = { ...source, content: quote }
    const v = verify(prospect, [s], {
      identity: { ...identity, evidence: { sourceId: s.id, quote } },
      signals: [],
    })
    assert.equal(v.identity.status, 'unconfirmed')
  }
})
test('event invitations and retrieval ellipses exclude otherwise high-scoring passages', () => {
  for (const quote of [
    prospect.name,
    'Join us online to discuss market opportunities.',
    'Our deployment includes [...] a new facility.',
  ]) {
    const s = { ...source, content: source.content + ' ' + quote }
    const v = verify(prospect, [s], { identity, signals: [{ ...signal, quote, fact: quote }] })
    assert.ok(v.signals[0].reasons.length)
  }
})
test('writing cannot insert model-authored prospect facts or unprovided seller capabilities', async () => {
  const ctx = {
    config: cfg,
    calls: [],
    fetcher: async () =>
      response({ topic: 'guaranteed savings', evidenceTopic: 'a new procurement office', question: 'relevant' }),
  }
  await assert.rejects(generateDraft(prospect, signal, ctx), /not a usable excerpt/)
  ctx.fetcher = async () =>
    response({
      topic: 'Invoice reconciliation software',
      evidenceTopic: 'a new procurement office',
      question: 'relevant',
      claim: 'The buyer has a backlog.',
    })
  await assert.rejects(generateDraft(prospect, signal, ctx), /failed validation/)
})

test('a model mismatch fails without substitution', async () => {
  const schema = z.strictObject({ ok: z.boolean() })
  await assert.rejects(
    structured({
      name: 'probe',
      schema,
      check: schema,
      config: cfg,
      calls: [],
      stage: 'draft',
      data: {},
      instruction: 'test',
      fetcher: async () =>
        Response.json({
          model: 'another-model',
          choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }],
        }),
    }),
    /different model/,
  )
})

test('outreach rejects invented evidence and preserves the supplied offer', async () => {
  const choice = {topic:'Invoice reconciliation software',evidenceTopic:'an overseas merger',question:'compare'}
  const ctx = {config:cfg,calls:[],fetcher:async()=>response(choice)}
  await assert.rejects(generateDraft(prospect,signal,ctx), /verified passage/)
  choice.evidenceTopic='a new procurement office'
  const draft=await generateDraft(prospect,{...signal,publicationDate:"2026-10-01"},ctx)
  assert.match(draft.body, /piece from October 2026/)
  assert.ok(draft.body.includes(choice.evidenceTopic))
  assert.ok(draft.body.includes('invoice reconciliation software for finance teams'))
  assert.ok(draft.body.endsWith('?'))
})
