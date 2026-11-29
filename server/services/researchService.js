import { createHash } from 'node:crypto'
import { z } from 'zod'
import { publicUrl, hostOf } from '../validation.js'
import { requestJson, ServiceError } from './providers.js'

export function makeQueries({ name, title, company, website, product }) {
  const host = hostOf(website)
  return [
    '"' + name + '" "' + company + '" ' + title,
    'site:' + host + ' "' + name + '" leadership team',
    'site:' +
      host +
      ' announcements initiatives expansion ' +
      product.split(/\s+/).slice(0, 10).join(' '),
    '"' + company + '" ' + host + ' launch hiring partnership investment',
  ].map((query) => query.slice(0, 390))
}
const searchResult = z.object({
  results: z
    .array(
      z.object({
        url: z.string(),
        title: z.string(),
        content: z.string(),
        published_date: z.string().nullish(),
      }),
    )
    .max(10),
})
export function normalizedDay(raw) {
  if (!raw || !/\b\d{4}\b/.test(raw)) return null
  const iso = /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(raw)
  if (!iso && !/^(?:[A-Z][a-z]{2},\s*)?\d{1,2} [A-Z][a-z]{2} \d{4}\b/.test(raw)) return null
  const time = Date.parse(raw)
  if (!Number.isFinite(time)) return null
  const day = new Date(time).toISOString().slice(0, 10)
  if (iso) {
    const stated = raw.slice(0, 10)
    if (!z.iso.date().safeParse(stated).success) return null
    return stated
  }
  const statedDay = raw.match(/(?:^|,\s*)(\d{1,2}) /)?.[1]
  if (statedDay && /GMT$/.test(raw) && Number(day.slice(-2)) !== Number(statedDay)) return null
  return day
}
export function deduplicate(groups, queries) {
  const sources = new Map()
  for (const [i, results] of groups.entries()) {
    for (const item of results) {
      if (!publicUrl(item.url) || !item.content.trim()) continue
      const url = new URL(item.url)
      url.hash = ''
      for (const key of [...url.searchParams.keys()])
        if (/^utm_|^(fbclid|gclid)$/i.test(key)) url.searchParams.delete(key)
      url.searchParams.sort()
      const canonical = url.href.replace(/\/$/, '')
      const prior = sources.get(canonical)
      if (prior) {
        prior.publicationDate ??= normalizedDay(item.published_date)
        if (!prior.queries.includes(queries[i])) prior.queries.push(queries[i])
        continue
      }
      sources.set(canonical, {
        id: 'S-' + createHash('sha256').update(canonical).digest('hex').slice(0, 12),
        url: item.url,
        title: item.title.slice(0, 300),
        content: item.content.trim().slice(0, 3500),
        publicationDate: normalizedDay(item.published_date),
        queries: [queries[i]],
      })
    }
  }
  return [...sources.values()]
}
export async function research(queries, ctx) {
  const searches = await Promise.allSettled(
    queries.map(async (query) => {
      const data = await requestJson({
        provider: 'Tavily',
        url: 'https://api.tavily.com/search',
        key: ctx.config.TAVILY_API_KEY,
        stage: 'search',
        calls: ctx.calls,
        fetcher: ctx.fetcher,
        payload: {
          query,
          max_results: 4,
          search_depth: 'basic',
          include_published_date: true,
          include_answer: false,
        },
      })
      const result = searchResult.safeParse(data)
      if (!result.success)
        throw new ServiceError('invalid_response', 'Tavily returned an unexpected search result.')
      return result.data.results
    }),
  )
  const failure = searches.find((item) => item.status === 'rejected')
  if (failure) throw failure.reason
  return deduplicate(
    searches.map((item) => item.value),
    queries,
  )
}
