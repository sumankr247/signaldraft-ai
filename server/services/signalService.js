import { z } from 'zod'
import { isCompanySite } from '../validation.js'
import { structured } from './providers.js'

const reference = z.strictObject({ sourceId: z.string(), quote: z.string() })
const identity = z.strictObject({
  status: z.enum(['confirmed', 'ambiguous', 'unconfirmed']),
  explanation: z.string(),
  evidence: reference.nullable(),
})
const candidate = reference.extend({
  fact: z.string(),
  opportunity: z.string(),
  publicationDate: z.string().nullable(),
  productRelevance: z.number(),
  roleRelevance: z.number(),
})
const extraction = z.strictObject({ identity, signals: z.array(candidate) })
const short = z.string().trim().min(1).max(800)
const checkedReference = reference.extend({
  sourceId: short,
  quote: z.string().trim().min(12).max(1000),
})
const relevance = z.number().int().min(0).max(100)
const checked = extraction.extend({
  identity: identity.extend({ explanation: short, evidence: checkedReference.nullable() }),
  signals: z
    .array(
      candidate.extend({
        ...checkedReference.shape,
        fact: short,
        opportunity: short,
        publicationDate: z.iso.date().nullable(),
        productRelevance: relevance,
        roleRelevance: relevance,
      }),
    )
    .max(6),
})
export function extractSignals(prospect, sources, ctx) {
  return structured({
    ...ctx,
    stage: 'extract',
    name: 'research_signals',
    schema: extraction,
    check: checked,
    instruction:
      'Identify whether the supplied person is currently associated with the specified company in a compatible role. Require explicit corroboration. Set ambiguous for conflicting identities or employers, unconfirmed for missing evidence. Provide a verbatim identity passage naming the person and employer (on the company site the employer may be implicit). Extract at most six distinct business developments about this company. Exclude facts about namesakes and other businesses. For each give the source ID, a contiguous verbatim quote of 12–1000 characters supporting the fact, a short observed fact copied verbatim from within that quote, a separate inferred opportunity and integer semantic relevance scores 0–100 for product and role (0 unrelated, 50 indirect, 100 directly applicable). Use supplied publisher date metadata when available, otherwise only an explicitly labelled ISO publication date in the passage. Otherwise use null. Never infer publication dates from event dates or search times. Use an empty array if evidence is insufficient.',
    data: {
      prospect,
      sources: sources.map(({ id, url, title, content, publicationDate }) => ({
        id,
        url,
        title,
        content,
        publicationDate,
      })),
    },
  })
}
const whitespace = (text) => text.normalize('NFC').replace(/\s+/g, ' ').trim()
const contains = (text, needle) => (' ' + words(text) + ' ').includes(' ' + words(needle) + ' ')
const words = (value) =>
  whitespace(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
function hasQuote(source, quote) {
  return source && quote && whitespace(source.content).includes(whitespace(quote))
}

export function verify(prospect, sources, extracted) {
  const byId = new Map(sources.map((s) => [s.id, s]))
  let identity = { ...extracted.identity }
  if (identity.status === 'confirmed') {
    const ref = identity.evidence,
      source = byId.get(ref?.sourceId)
    if (
      !hasQuote(source, ref?.quote) ||
      !contains(ref.quote, prospect.name) ||
      !(isCompanySite(source.url, prospect.website) || contains(ref.quote, prospect.company))
    ) {
      identity = {
        status: 'unconfirmed',
        explanation: 'The cited passage does not verify the prospect and company together.',
        evidence: null,
      }
    }
  } else if (!hasQuote(byId.get(identity.evidence?.sourceId), identity.evidence?.quote)) {
    identity.evidence = null
  }
  const signals = extracted.signals.map((candidate) => {
    const source = byId.get(candidate.sourceId),
      reasons = []
    if (!source) reasons.push('Unknown source ID.')
    else {
      if (!hasQuote(source, candidate.quote))
        reasons.push('Evidence quote does not match the retrieved passage.')
      if (!whitespace(candidate.quote).includes(whitespace(candidate.fact)))
        reasons.push('Observed fact is not a verbatim excerpt of the evidence.')
      if (!isCompanySite(source.url, prospect.website) && !contains(candidate.quote, prospect.company)) {
        reasons.push('External evidence does not name the target company.')
      }
    }
    // Read a labelled date independently so an omitted model date cannot bypass the age gate.
    const labelled = source?.content.match(
      /\bpublished(?:\s+on|\s+date)?\s*[:–-]?\s*(\d{4}-\d{2}-\d{2})\b/i,
    )?.[1]
    const publicationDate =
      source?.publicationDate ?? (z.iso.date().safeParse(labelled).success ? labelled : null)
    if (candidate.publicationDate && candidate.publicationDate !== publicationDate) {
      reasons.push('Claimed publication date is unsupported.')
    }
    return { ...candidate, publicationDate, reasons }
  })
  return { identity, signals }
}
