import { createHash } from 'node:crypto'
import { z } from 'zod'
import { publicUrl, hostOf, isCompanySite, hasRole } from '../validation.js'
import { requestJson, ServiceError } from './providers.js'

export function makeQueries({ name, title, company, website, product }) {
  const host = hostOf(website)
  return [
    '"' + name + '" "' + company + '" ' + title,
    'site:' + host + ' "' + name + '" ' + title + ' leadership',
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
        raw_content: z.string().nullish(),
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
// Preserve the best name/role occurrence before either excerpt budget is applied.
function identityAnchor(content, prospect) {
  if (!prospect) return -1
  const target = prospect.name.toLowerCase()
  const lower = content.toLowerCase()
  const first = lower.indexOf(target)
  for (let at = first; at >= 0; at = lower.indexOf(target, at + target.length)) {
    if (hasRole(content.slice(Math.max(0, at - 60), at + target.length + 135), prospect.title)) return at
  }
  return first
}
export function deduplicate(groups, queries, prospect) {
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
      const content = item.content.trim()
      const at = identityAnchor(content, prospect)
      const start = Math.max(0, Math.min(at - 400, content.length - 3500))
      const excerpt = content.slice(start, start + 3500)
      if (prior) {
        if (at >= 0 && identityAnchor(prior.content, prospect) < 0) prior.content = excerpt
        prior.publicationDate ??= normalizedDay(item.published_date)
        if (!prior.queries.includes(queries[i])) prior.queries.push(queries[i])
        continue
      }
      sources.set(canonical, {
        id: 'S-' + createHash('sha256').update(canonical).digest('hex').slice(0, 12),
        url: item.url,
        title: item.title.slice(0, 300),
        content: excerpt,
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
    const person = identityAnchor(source.content, prospect)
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
export function identityQuery(prospect) {
  return 'site:' + hostOf(prospect.website) + ' "' + prospect.name + '" ' + prospect.title + ' leadership founders management'
}
const extractedPages = z.object({
  results: z.array(z.object({ url: z.string(), raw_content: z.string() })).max(2),
})

// Follow only directory links actually published by the supplied employer.
// Strip nested image labels before reading Markdown navigation links.
export function directoryLinks(content, base, website) {
  const links = new Map()
  const text = content.replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, '')
  for (const match of text.matchAll(/\[([^\]\n]+)\]\(([^)\s]+)\)/g)) {
    let url
    try { url = new URL(match[2], base) } catch { continue }
    if (!publicUrl(url.href) || !isCompanySite(url.href, website) || url.search) continue
    url.hash = ''
    const label = match[1].toLowerCase().trim()
    const labels = /^(?:(?:meet|about) (?:our|the) )?(?:our )?(?:team|founders|leadership|management|executives|board of directors)$/
    const priority = labels.test(label) ? 0 : /^(?:investors?|investor relations|about us|about)$/.test(label) ? 1 : 2
    if (priority < 2 && url.href !== base) links.set(url.href, priority)
  }
  return [...links].sort((a, b) => a[1] - b[1]).slice(0, 2).map(([url]) => url)
}

async function readOfficialPages(urls, prospect, ctx) {
  const data = await requestJson({
    provider: 'Tavily', url: 'https://api.tavily.com/extract', key: ctx.config.TAVILY_API_KEY,
    stage: 'verify', calls: ctx.calls, fetcher: ctx.fetcher,
    payload: { urls, format: 'markdown', extract_depth: 'basic', timeout: 12 },
  })
  const parsed = extractedPages.safeParse(data)
  if (!parsed.success) throw new ServiceError('invalid_response', 'Tavily returned an unexpected page extraction.')
  return parsed.data.results.filter(page => publicUrl(page.url) && isCompanySite(page.url, prospect.website))
}

function hasIdentityWindow(text, prospect) {
  const at = identityAnchor(text, prospect)
  return at >= 0 && hasRole(text.slice(Math.max(0, at - 60), at + prospect.name.length + 180), prospect.title)
}

async function identityPages(results, prospect, ctx) {
  const official = results.filter(item => publicUrl(item.url) && isCompanySite(item.url, prospect.website))
  if (!official.some(item => hasIdentityWindow(item.raw_content || item.content, prospect))) {
    // Search rankings can return only product articles. Read the home page and
    // at most two linked directories, once, without another search or crawl.
    const [home] = await readOfficialPages([new URL('/', prospect.website).href], prospect, ctx)
    if (home) {
      const pages = [home]
      const links = directoryLinks(home.raw_content, home.url, prospect.website)
      if (!hasIdentityWindow(home.raw_content, prospect) && links.length) {
        // Extractors can index the www and apex representations differently.
        // Use the spare batch slot only for the same path on the employer's apex.
        const first = new URL(links[0])
        if (links.length === 1 && first.hostname.startsWith('www.') &&
            hostOf(first.href) === hostOf(prospect.website)) {
          first.hostname = hostOf(first.href)
          links.push(first.href)
        }
        pages.push(...await readOfficialPages(links, prospect, ctx))
      }
      for (const page of pages) {
        if (hasIdentityWindow(page.raw_content, prospect))
          official.unshift({ url: page.url, title: page.url, content: page.raw_content })
      }
    }
  }
  return official.map(item => {
    const raw = item.raw_content || item.content
    const body = hasIdentityWindow(raw, prospect) ? raw : item.content
    return { ...item, content: body }
  })
}

export async function research(queries, prospect, ctx, identityOnly = false) {
  const searches = await Promise.allSettled(
    queries.map(async (query) => {
      const data = await requestJson({
        provider: 'Tavily',
        url: 'https://api.tavily.com/search',
        key: ctx.config.TAVILY_API_KEY,
        stage: identityOnly ? 'verify' : 'search',
        calls: ctx.calls,
        fetcher: ctx.fetcher,
        payload: {
          query,
          max_results: 4,
          search_depth: identityOnly ? 'advanced' : 'basic',
          ...(query.startsWith('site:') ? { include_domains: [hostOf(prospect.website)] } : {}),
          ...(identityOnly ? { include_raw_content: true } : {}),
          include_published_date: true,
          include_answer: false,
        },
      })
      const result = searchResult.safeParse(data)
      if (!result.success)
        throw new ServiceError('invalid_response', 'Tavily returned an unexpected search result.')
      if (!identityOnly) return result.data.results
      return identityPages(result.data.results, prospect, ctx)
    }),
  )
  const failure = searches.find((item) => item.status === 'rejected')
  if (failure) throw failure.reason
  const groups = searches.map((item) => item.value)
  const unique = deduplicate(groups, queries, prospect)
  return {
    sources: selectSources(unique, prospect, queries),
    uniqueCount: unique.length,
    retrievedCount: groups.reduce((sum, group) => sum + group.length, 0),
  }
}
