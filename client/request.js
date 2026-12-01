class RequestError extends Error {
  constructor(message, { status, retryable = false } = {}) {
    super(message)
    this.status = status
    this.retryable = retryable
  }
}

function unavailable(method) {
  return new RequestError(
    method === 'GET'
      ? 'Could not reach the workspace. The connection may be interrupted or the server may be starting.'
      : 'Could not confirm this change. Check the current workspace state before trying again.',
    { retryable: true },
  )
}

export async function requestJson(path, options, fetcher = fetch) {
  const { method, signal } = options
  const deadline = AbortSignal.timeout(15000)
  const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline
  let response, data
  try {
    response = await fetcher(path, { ...options, signal: requestSignal })
    data = await response.json().catch(() => null)
  } catch (error) {
    if (signal?.aborted) throw error
    throw unavailable(method)
  }
  if (signal?.aborted) signal.throwIfAborted()
  if (deadline.aborted || ([502, 503, 504].includes(response.status) && !data?.error))
    throw unavailable(method)
  if (!response.ok) {
    throw new RequestError(
      data?.issues?.map((issue) => issue.field + ' · ' + issue.message).join(' / ') ||
        data?.error || 'The server could not complete this request.',
      { status: response.status, retryable: response.status === 408 || response.status >= 500 },
    )
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw unavailable(method)
  return data
}
