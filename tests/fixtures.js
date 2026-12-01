/* Synthetic evidence and provider responses for automated tests only. */
export const prospect = {
  name: 'Alex Vale',
  title: 'Finance Director',
  company: 'Fixture Works',
  website: 'https://fixture.example',
  product: 'Invoice reconciliation software for finance teams.',
}
export const identityQuote = 'Alex Vale is the Finance Director at Fixture Works.'
export const quote = 'Fixture Works opened a new procurement office.'
export const published = new Date().toISOString().slice(0, 10)
export const result = {
  title: 'Fixture Works announcement',
  url: 'https://fixture.example/news/office',
  content: identityQuote + ' ' + quote,
  published_date: published,
}
export const source = { id: 'S-test', ...result, publicationDate: published }
export const signal = {
  sourceId: source.id,
  quote,
  fact: quote,
  opportunity: 'A new office may add invoice matching work.',
  productRelevance: 90,
  roleRelevance: 95,
  publicationDate: published,
}
export const identity = {
  status: 'confirmed',
  explanation: 'The quoted passage connects the director and employer.',
  evidence: { sourceId: source.id, quote: identityQuote },
}
export const draft = {
  subject: 'Procurement at Fixture Works',
  body: 'Hi Alex,\n\nI saw that Fixture Works opened a procurement office. Would invoice reconciliation software be useful as that office gets established?',
}
export function fixtureFetch(mode, requests) {
  return async (url, options) => {
    const payload = JSON.parse(options.body)
    requests.push({ url, payload })
    if (url === 'https://api.tavily.com/search') {
      if (mode === 'denied') return new Response(null, { status: 401 })
      if (mode === 'identityFallback' && payload.include_raw_content) {
        return Response.json({ results: [{
          ...result,
          title: 'Fixture Works leadership',
          raw_content: 'Meet our team\n\nAlex Vale\n\nFinance Director at Fixture Works.',
        }] })
      }
      return Response.json({ results: mode === 'empty' ? [] : [result] })
    }
    if (url !== 'https://api.openai.com/v1/chat/completions')
      throw new Error('Unexpected test request destination')
    const format = payload.response_format.json_schema
    if (!format.strict) throw new Error('Strict output required')
    let generated
    if (format.name === 'research_signals') {
      const { sources } = JSON.parse(payload.messages[1].content),
        sourceId = sources[0].id
      generated = {
        identity: {
          ...identity,
          status: mode === 'ambiguous' ? 'ambiguous' : 'confirmed',
          evidence: { sourceId, quote: mode === 'identityFallback' ? 'Finance Director at Fixture Works.' : identityQuote },
        },
        signals: [
          {
            sourceId,
            passage: mode === 'badQuote' ? 99 : 1,
            context: 'company_activity',
            opportunity: signal.opportunity,
            productRelevance: 90,
            roleRelevance: 95,
            publicationDate: published,
          },
        ],
      }
    } else if (format.name === 'identity_review') {
      const { sources } = JSON.parse(payload.messages[1].content)
      generated = {
        status: 'confirmed', explanation: 'Employer directory entry.',
        references: [{ sourceId: sources[0].id, quote: 'Alex Vale\n\nFinance Director at Fixture Works.' }],
      }
    } else
      generated =
        mode === 'malformed'
          ? { subject: '', body: 'invalid' }
          : {
              topic: 'Invoice reconciliation software',
              evidenceTopic: 'a new procurement office',
              question: 'relevant',
            }
    return Response.json({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(generated) } }],
    })
  }
}
