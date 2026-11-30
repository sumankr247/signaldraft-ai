import { z } from 'zod'
import { draftText } from '../validation.js'
import { structured, ServiceError } from './providers.js'

// Only seller-supplied phrases, verified evidence and fixed questions can enter
// generated copy. Human edits remain a separate, revision-checked operation.
const writing = z.strictObject({
  topic: z.string(),
  opening: z.enum(['caught my attention', 'stood out to me']),
  question: z.enum(['compare', 'relevant', 'explore']),
})
export async function generateDraft(prospect, signal, ctx) {
  const choice = await structured({
    ...ctx,
    stage: 'draft',
    name: 'outreach_email',
    schema: writing,
    check: writing.extend({ topic: z.string().trim().min(2).max(85) }),
    instruction:
      'Compose a concise outreach email by choosing its subject topic, opening and closing question. For topic, copy a short self-contained noun phrase of 2–9 words exactly from the product description, in its original order. Choose the phrase most relevant to this specific evidence and role. Exclude performance claims, punctuation and superlatives. The server inserts the verified quotation and your chosen product phrase into the email.',
    data: { prospect, verifiedQuote: signal.quote, possibleOpportunity: signal.opportunity },
  })
  const product = prospect.product.normalize('NFC')
  const topic = choice.topic.normalize('NFC')
  const offset = product.toLowerCase().indexOf(topic.toLowerCase())
  if (offset < 0 || topic.split(/\s+/).length > 9 || !/^[\p{L}\p{N}][\p{L}\p{N} &’'/-]*$/u.test(topic)) {
    throw new ServiceError(
      'ungrounded_draft',
      'The proposed email topic was not a usable excerpt of the supplied product description.',
    )
  }
  const phrase = product.slice(offset, offset + topic.length)
  const month = signal.publicationDate
    ? new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(signal.publicationDate),
      )
    : ''
  const passage = month ? 'A ' + month + ' passage about ' : 'A passage about '
  const ask = {
    compare: 'Would it be useful to compare approaches to ' + phrase + '?',
    relevant: 'Would ' + phrase + ' be relevant to your team?',
    explore: 'Would it be worth exploring ' + phrase + ' together?',
  }[choice.question]
  return draftText.parse({
    subject: phrase[0].toUpperCase() + phrase.slice(1),
    body:
      'Hi ' +
      prospect.name.split(/\s+/)[0] +
      ',\n\n' +
      passage +
      prospect.company +
      ' ' +
      choice.opening +
      ':\n\n> ' +
      signal.quote +
      '\n\n' +
      ask,
  })
}
