import { createHash } from 'node:crypto'
import { z } from 'zod'
import { publicUrl, hostOf, isCompanySite, hasRole } from '../validation.js'
import { requestJson, ServiceError } from './providers.js'

export function makeQueries({ name, title, company, website, product }) {
  const host = hostOf(website)
  return [
    '"' + name + '" "' + company + '" ' + title,
    'site:' + host + ' "' + name + '" leadership team',
    'site:' + host + ' (announced OR launched OR hiring) ' + product.split(/\s+/).slice(0, 10).join(' '),
    '"' +
      company +
      '" ' +
      host +
      ' news partnership investment ' +
      product.split(/\s+/).slice(0, 5).join(' '),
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
// Keep two identity passages and four business passages within a fixed evidence budget.
export function selectSources(sources, prospect, queries) {
  const terms = [...new Set(prospect.product.toLowerCase().match(/[a-z]{4,}/g) || [])]
  const pool = sources.map((source) => {
    const content = source.content.toLowerCase()
    const person = content.indexOf(prospect.name.toLowerCase())
    const matches = terms.filter((term) => content.includes(term))
    const official = isCompanySite(source.url, prospect.website)
    const roleMention =
      person >= 0 &&
      hasRole(source.content.slice(Math.max(0, person - 90), person + 245), prospect.title)
    const announcement =
      /press[-/]release|newsroom|announcement|careers|engineering.blog|investor.*news/i.test(source.url)
    const advice = /\/(how-to|learning|team-playbook)|best-.*software/i.test(source.url)
    const business = source.queries.some((q) => queries.slice(2).includes(q))
    return {
      source,
      person,
      matches,
      official,
      business,
      identityScore:
        (roleMention ? 10 : 0) +
        (person >= 0 ? 10 : 0) +
        (official ? 5 : 0) +
        (/leadership|management|people/i.test(source.url) ? 2 : 0),
      businessScore:
        (announcement ? 8 : 0) -
        (advice ? 7 : 0) +
        (business ? 8 : 0) +
        (official ? 4 : 0) +
        Math.min(matches.length, 6) +
        (source.publicationDate ? 1 : 0),
    }
  })
  const identities = pool
    .filter((p) => p.person >= 0)
    .sort((a, b) => b.identityScore - a.identityScore)
    .slice(0, 2)
  const ordered = [
    ...identities,
    ...pool.filter((p) => !identities.includes(p)).sort((a, b) => b.businessScore - a.businessScore),
  ]
  const seen = new Set()
  const selected = ordered
    .filter(({ source }) => {
      const url = new URL(source.url)
      const path = url.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?\//i, '/').replace(/\/$/, '')
      const article = hostOf(source.url) + path + '|' + source.title.trim().toLowerCase()
      if (seen.has(article)) return false
      seen.add(article)
      return true
    })
    .slice(0, 6)
  return selected.map((entry) => {
    const { source } = entry
    const anchor = identities.includes(entry)
      ? entry.person
      : entry.matches.length
        ? source.content.toLowerCase().indexOf(entry.matches[0])
        : 0
    const start = Math.max(0, Math.min(anchor - 250, source.content.length - 1150))
    return { ...source, content: source.content.slice(start, start + 1150) }
  })
}
export async function research(queries, prospect, ctx) {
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
  const groups = searches.map((item) => item.value)
  const unique = deduplicate(groups, queries)
  return {
    sources: selectSources(unique, prospect, queries),
    uniqueCount: unique.length,
    retrievedCount: groups.reduce((sum, group) => sum + group.length, 0),
  }
}
