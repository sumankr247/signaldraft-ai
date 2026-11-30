import { z } from 'zod'
import { draftText } from '../validation.js'
import { structured, ServiceError } from './providers.js'

// Only seller-supplied phrases, verified evidence and fixed questions can enter
// generated copy. Human edits remain a separate, revision-checked operation.
const writing = z.strictObject({
  topic: z.string(),
  evidenceTopic: z.string(),
  question: z.enum(['compare', 'relevant', 'explore']),
})
export async function generateDraft(prospect, signal, ctx) {
  const choice = await structured({
    ...ctx,
    stage: 'draft',
    name: 'outreach_email',
    schema: writing,
    check: writing.extend({ evidenceTopic: z.string().trim().min(2).max(95), topic: z.string().trim().min(2).max(85) }),
    instruction:
      'Write to this person about one concrete activity in the verified passage. Pick evidenceTopic as a short, self-contained noun phrase copied exactly from that passage: prefer the distinctive initiative, audience or work being discussed. Use a contiguous substring with identical casing, punctuation and hyphens. Preserve qualifiers. Avoid names alone, pronouns, relative dates and whole sentences. Pick topic as an exact noun phrase from the seller brief. Choose a closing question that invites a useful conversation about the connection. The renderer supplies the offer and date. Never claim an internal need, outcome or budget.',
    data: { prospect, verifiedQuote: signal.quote },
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
  const focus = choice.evidenceTopic
  if (!signal.quote.includes(focus) || /[\r\n.!?]/.test(focus) || focus.split(/\s+/).length > 14) {
    throw new ServiceError('ungrounded_draft', 'The research reference was not a usable excerpt of the verified passage.')
  }
  const offer = product.replace(/[.!?]+$/, '')
  const seller = /^(we|our|I)\b/i.test(offer)
    ? offer
    : 'Our focus is ' + offer.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())
  const closing = {
    compare: 'Would you be open to comparing approaches?',
    relevant: 'Is that something you’d find useful for your team?',
    explore: 'Would a short conversation about how that might fit be useful?',
  }[choice.question]
  const reading = month ? 'about ' + prospect.company + ' in a piece from ' + month : 'about ' + prospect.company
  return draftText.parse({
    subject: phrase[0].toUpperCase() + phrase.slice(1),
    body: 'Hi ' + prospect.name.split(/\s+/)[0] + ',\n\nI was reading ' + reading +
      '. The mention of ' + focus + ' caught my eye.\n\n' +
      seller + '. I thought there might be some overlap with your work.\n\n' + closing
  })
}
