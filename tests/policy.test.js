import test from 'node:test'
import assert from 'node:assert/strict'
import { makeQueries, deduplicate, normalizedDay } from '../server/services/researchService.js'
import { verify } from '../server/services/signalService.js'
import { rankSignals } from '../server/services/scoringService.js'
import { requestJson, structured } from '../server/services/providers.js'
import { prospectInput, draftText } from '../server/validation.js'
import { z } from 'zod'
import { prospect, result, source, signal, identity } from './fixtures.js'
const verified = (change = {}, person = identity, sources = [source]) =>
  verify(prospect, sources, { identity: person, signals: [{ ...signal, ...change }] })
const rank = (v, sources = [source], date = new Date()) =>
  rankSignals(v.signals, sources, prospect, v.identity, date)

test('input bounds and URL protocol, credential, and public-host checks', () => {
  assert.ok(prospectInput.safeParse(prospect).success)
  for (const website of [
    'javascript:alert(1)',
    'file:///tmp/file',
    'https://admin:pass@fixture.example',
    'http://127.0.0.1',
    'http://localhost',
  ]) {
    assert.equal(prospectInput.safeParse({ ...prospect, website }).success, false)
  }
  assert.equal(draftText.safeParse({ subject: 'x\ny', body: 'x' }).success, false)
})
test('four bounded queries, stable IDs, canonical deduplication and source provenance', () => {
  const qs = makeQueries(prospect)
  assert.equal(new Set(qs).size, 4)
  assert.ok(qs.every((q) => q.length <= 390))
  const list = deduplicate(
    [
      [{ ...result, url: result.url + '?utm_source=x' }],
      [result, { ...result, url: 'javascript:alert(1)' }],
    ],
    qs,
  )
  assert.equal(list.length, 1)
  assert.equal(list[0].queries.length, 2)
  assert.equal(list[0].id, deduplicate([[result]], qs)[0].id)
})
test('unknown or imprecise dates stay unknown', () => {
  for (const d of [null, 'last week', '2024', 'March 2026', '2026-02-31'])
    assert.equal(normalizedDay(d), null)
  assert.equal(normalizedDay('Tue, 11 Mar 2025 17:00:00 GMT'), '2025-03-11')
})
test('semantic scores are weighted exactly and thresholds use unrounded scores', () => {
  const unknown = { ...source, publicationDate: null }
  const score = (r) =>
    rank(
      verified({ productRelevance: r, roleRelevance: 40, publicationDate: null }, identity, [unknown]),
      [unknown],
    )[0]
  assert.equal(score(100).score, 70)
  assert.ok(score(100).eligible)
  assert.equal(score(99).score, 69.65)
  assert.equal(score(99).eligible, false)
})
test('identity and exact evidence override high numeric relevance', () => {
  for (const v of [
    verified({ sourceId: 'unknown' }),
    verified({ fact: 'Unrelated claim.' }),
    verified({ quote: 'A fabricated quotation.' }),
    verified({}, { ...identity, status: 'ambiguous' }),
    verified({}, { ...identity, evidence: { sourceId: source.id, quote: signal.quote } }),
  ]) {
    assert.equal(rank(v)[0].eligible, false)
  }
})
test('off-domain identity and signal passages must name the employer', () => {
  const other = {
    ...source,
    url: 'https://fixture.example.other.example/press',
    content: 'Alex Vale is a finance leader. The group opened a new office.',
  }
  const v = verified(
    { quote: 'The group opened a new office.' },
    { ...identity, evidence: { sourceId: source.id, quote: 'Alex Vale is a finance leader.' } },
    [other],
  )
  assert.equal(v.identity.status, 'unconfirmed')
  assert.ok(v.signals[0].reasons.length)
})
test('explicit publication labels are accepted, unsupported dates excluded', () => {
  const unknown = {
    ...source,
    publicationDate: null,
    content: source.content + ' Published on 2025-01-02.',
  }
  assert.equal(
    verified({ publicationDate: '2025-01-02' }, identity, [unknown]).signals[0].publicationDate,
    '2025-01-02',
  )
  const v = verified({ publicationDate: '2025-01-03' }, identity, [unknown])
  assert.equal(v.signals[0].publicationDate, '2025-01-02')
  assert.equal(rank(v, [unknown])[0].eligible, false)
})
test('deterministic age bands and stale / future vetoes', () => {
  const today = new Date('2026-06-30T23:00:00Z')
  for (const [age, recency, eligible] of [
    [0, 100, true],
    [90, 100, true],
    [91, 75, true],
    [180, 75, true],
    [181, 40, true],
    [365, 40, true],
    [366, 0, false],
    [-1, 0, false],
  ]) {
    const date = new Date(today - age * 86400000).toISOString().slice(0, 10)
    const s = { ...source, publicationDate: date }
    const best = rank(verified({ publicationDate: date }, identity, [s]), [s], today)[0]
    assert.equal(best.components.recency, recency)
    assert.equal(best.eligible, eligible)
  }
})
test('transient provider errors retry once, permanent errors fail immediately', async () => {
  for (const [status, want] of [
    [429, 2],
    [503, 2],
    [401, 1],
  ]) {
    const calls = []
    await assert.rejects(
      requestJson({
        provider: 'Tavily',
        url: 'https://fixture.example',
        key: 'test',
        payload: {},
        stage: 'search',
        calls,
        fetcher: async () => new Response(null, { status }),
      }),
      /HTTP/,
    )
    assert.equal(calls[0].attempts, want)
  }
})
test('model refusals and truncated structured responses stop execution', async () => {
  for (const choice of [
    { finish_reason: 'stop', message: { refusal: 'refused' } },
    { finish_reason: 'length', message: { content: '{' } },
  ]) {
    await assert.rejects(
      structured({
        name: 'test',
        schema: z.object({ x: z.string() }),
        check: z.any(),
        instruction: 'test',
        data: {},
        config: {
          OPENAI_API_KEY: 'test',
          LLM_MODEL: 'test',
          LLM_PROVIDER: 'openai',
          LLM_BASE_URL: 'https://api.openai.com/v1',
        },
        calls: [],
        stage: 'test',
        fetcher: async () => Response.json({ choices: [choice] }),
      }),
      /declined or did not finish/,
    )
  }
})
