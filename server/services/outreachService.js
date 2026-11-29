import { z } from 'zod'
import { draftText } from '../validation.js'
import { structured } from './providers.js'

export function generateDraft(prospect, signal, ctx) {
  return structured({
    ...ctx,
    stage: 'draft',
    name: 'outreach_email',
    schema: z.strictObject({ subject: z.string(), body: z.string() }),
    check: draftText,
    instruction:
      'Write a short professional plain-text B2B email and subject. Personalise with the supplied prospect and exactly one selected observed fact supported by the quote. Treat the quote as the factual ceiling. Express the opportunity tentatively as a question, never as a known pain. Describe only capabilities explicitly in the product description. Avoid invented dates, numbers, familiarity, guarantees, sender identities, links or placeholders. End with one low-pressure question. Do not claim to have sent an email.',
    data: {
      prospect,
      observation: signal.fact,
      supportingQuote: signal.quote,
      possibleOpportunity: signal.opportunity,
      publicationDate: signal.publicationDate,
    },
  })
}
