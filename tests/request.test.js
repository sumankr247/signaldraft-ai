import test from 'node:test'
import assert from 'node:assert/strict'
import { requestJson } from '../client/request.js'

test('network failure and a Render-style startup response allow read recovery', async () => {
  const failure = async () => { throw new TypeError('Failed to fetch') }
  const warming = async () => new Response('<html>Starting</html>', { status: 503 })
  const unexpected = async () => new Response('<html>Starting</html>')
  for (const fetcher of [failure, warming, unexpected]) {
    await assert.rejects(
      requestJson('/api/stats', { method: 'GET' }, fetcher),
      { message: /server may be starting/, retryable: true },
    )
  }
  const success = await requestJson('/api/stats', { method: 'GET' }, async () =>
    Response.json({ total: 4 }),
  )
  assert.deepEqual(success, { total: 4 })
})

test('authentication and validation errors remain actionable', async () => {
  await assert.rejects(
    requestJson('/api/stats', { method: 'GET' }, async () =>
      Response.json({ error: 'Enter a valid workspace access key.' }, { status: 401 }),
    ),
    { message: /valid workspace access key/, status: 401, retryable: false },
  )
  await assert.rejects(
    requestJson('/api/runs', { method: 'POST' }, async () =>
      Response.json({ issues: [{ field: 'name', message: 'Required' }] }, { status: 400 }),
    ),
    { message: 'name · Required', status: 400, retryable: false },
  )
})

test('write uncertainty and cancellation are distinguished', async () => {
  await assert.rejects(
    requestJson('/api/runs', { method: 'POST' }, async () => { throw new TypeError('offline') }),
    /Could not confirm this change/,
  )
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    requestJson('/api/stats', { method: 'GET', signal: controller.signal }, async (_path, init) => {
      init.signal.throwIfAborted()
    }),
    { name: 'AbortError' },
  )
})
