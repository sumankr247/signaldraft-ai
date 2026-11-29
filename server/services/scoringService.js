import { hostOf, isCompanySite } from '../validation.js'
export const weights = Object.freeze({ product: 35, role: 25, credibility: 25, recency: 15 })
export const threshold = 70
const institutions = ['sec.gov', 'companieshouse.gov.uk', 'reuters.com', 'apnews.com']
function credibility(source, website) {
  if (!source) return 0
  if (isCompanySite(source.url, website)) return 100
  const host = hostOf(source.url)
  return institutions.some((d) => host === d || host.endsWith('.' + d)) ? 85 : 50
}
export function rankSignals(signals, sources, prospect, identity, today = new Date()) {
  const midnight = Date.parse(today.toISOString().slice(0, 10))
  return signals
    .map((signal) => {
      const reasons = [...signal.reasons]
      if (identity.status !== 'confirmed') reasons.push('Prospect identity is ' + identity.status + '.')
      const age = signal.publicationDate
        ? (midnight - Date.parse(signal.publicationDate)) / 86400000
        : null
      if (age !== null && (age > 365 || age < 0 || !Number.isFinite(age)))
        reasons.push('Publication date is stale, invalid or in the future.')
      const recency = age === null || age < 0 || age > 365 ? 0 : age <= 90 ? 100 : age <= 180 ? 75 : 40
      const components = {
        product: signal.productRelevance,
        role: signal.roleRelevance,
        credibility: credibility(
          sources.find((s) => s.id === signal.sourceId),
          prospect.website,
        ),
        recency,
      }
      const points = Object.entries(weights).reduce(
        (sum, [key, weight]) => sum + components[key] * weight,
        0,
      )
      const score = points / 100
      if (score < threshold) reasons.push('Weighted score is below 70.')
      return { ...signal, components, score, reasons, eligible: !reasons.length }
    })
    .sort(
      (a, b) =>
        Number(b.eligible) - Number(a.eligible) ||
        b.score - a.score ||
        a.sourceId.localeCompare(b.sourceId) ||
        a.quote.localeCompare(b.quote),
    )
}
