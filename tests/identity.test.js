// Synthetic identity evidence for deterministic regression tests only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { assessIdentity } from '../server/services/identityService.js'
import { deduplicate, selectSources, identityQuery } from '../server/services/researchService.js'

const person = { name: 'Morgan Reed', title: 'Co-Founder & CEO', company: 'Northstar, Inc.', website: 'https://northstar.example', product: 'Invoice processing software' }
const staff = { id: 'one', title: 'Northstar leadership', url: 'https://investors.northstar.example/leadership', queries: ['identity'] }
function decide(content, quotes = [content], overrides = {}, source = staff, status = 'confirmed') {
  return assessIdentity({ ...person, ...overrides }, [{ ...source, content }],
    { status, explanation: 'Fixture identity decision.' }, quotes.map(quote => ({ sourceId: source.id, quote })))
}

test('adjacent headings establish the named officer on the official employer site', () => {
  const quote = '### Morgan Reed\n\nChief Executive Officer and Co-Founder'
  assert.equal(decide('Meet our founders\n' + quote, [quote]).status, 'confirmed')
})

test('compound titles may be supported by two named passages in the same source', () => {
  const quotes = ['Morgan Reed is the co-founder of Northstar.', 'Morgan Reed serves as chief executive officer at Northstar Inc.']
  const result = decide(quotes.join('\n'), quotes)
  assert.equal(result.status, 'confirmed')
  assert.equal(result.references.length, 2)
})

test('a neighbouring director, wrong role, former role or namesake cannot supply a title', () => {
  for (const text of [
    'Morgan Reed\nEngineering director\nRobin Lane\nCo-Founder and CEO',
    'Morgan Reed is the former Co-Founder and CEO of Northstar.',
    'Morgan Reed was the Co-Founder and CEO of Northstar.',
    'Morgan Reed, Chief Technology Officer',
  ]) assert.equal(decide(text).status, 'unconfirmed')
  assert.equal(decide('Morgan Reed, Co-Founder & CEO', undefined, {}, staff, 'ambiguous').status, 'ambiguous')
})

test('an external guest, mismatched employer and lookalike domain fail identity proof', () => {
  const text = 'Morgan Reed, Co-Founder & CEO'
  assert.equal(decide(text + ' at Other Corp.', [text]).status, 'unconfirmed')
  assert.equal(decide(text + ', Other Corp.', [text]).status, 'unconfirmed')
  assert.equal(decide(text, [text], {company:'Other Corp.'}).status, 'unconfirmed')
  assert.equal(decide(text, [text], {}, {...staff, url:'https://northstar.example.other.example/team'}).status, 'unconfirmed')
  assert.equal(decide(text + ' at Northstar Labs.').status, 'unconfirmed')
})

test('identity windows survive late and repeated search mentions', () => {
  const content = person.name + ' attended. ' + 'Reports and updates. '.repeat(240) + person.name + '\nCo-founder and CEO'
  const sources = deduplicate([[{...staff, content}]], ['identity'], person)
  const selected = selectSources(sources, person, ['identity'])
  assert.ok(selected[0].content.includes('Co-founder and CEO'))
  assert.ok(selected[0].content.length <= 1150)
  const query = identityQuery(person)
  for (const term of ['site:northstar.example', person.name, person.title]) assert.ok(query.includes(term))
})

test('founder card with a linked name cites the actual Markdown', () => {
  const quote = '[Morgan Reed](https://profiles.example/morgan)\n\nCo-Founder & CEO'
  const result = decide('Meet Our Founders\n\n' + quote + '\n\nEx-Director, Elsewhere', [quote])
  assert.equal(result.status, 'confirmed')
  assert.equal(result.evidence.quote, quote)
})

test('former staff sections and cropped compound affiliations cannot establish current employment', () => {
  const card = 'Morgan Reed, Co-Founder & CEO'
  assert.equal(decide('Former leadership:\n\n' + card, [card]).status, 'unconfirmed')
  assert.equal(decide(card + ' and director at Other Corp.', [card]).status, 'unconfirmed')
  const guest = { ...staff, title: 'Northstar investors', url: 'https://northstar.example/investors' }
  assert.equal(decide(card + '\nMeet our founders\nRobin Lane', [card], {}, guest).status, 'unconfirmed')
})

test('a title cannot cross a sentence boundary or be borrowed from a co-panelist', () => {
  const info = { title: 'CEO' }
  assert.equal(decide('Northstar CEO. Morgan Reed joined the call.', undefined, info).status, 'unconfirmed')
  assert.equal(decide('Morgan Reed and CEO Riley Moss', ['Morgan Reed and CEO'], info).status, 'unconfirmed')
})

test('an omitted or malformed model citation cannot hide an exact official staff card', async () => {
  const { reviewIdentity } = await import('../server/services/identityService.js')
  const quote = '[Morgan Reed](https://profiles.example/morgan)\n\nCo-Founder & CEO'
  const source = { ...staff, content: 'Meet our founders\n' + quote }
  const missing = { status: 'unconfirmed', explanation: 'Missing citation', references: [] }
  assert.equal(reviewIdentity(person, [source], missing).evidence.quote, quote)
  assert.equal(reviewIdentity(person, [source], { ...missing, status: 'ambiguous' }).status, 'ambiguous')
  assert.equal(reviewIdentity(person, [{...source, content: 'Morgan Reed\nRobin Lane\nCo-Founder & CEO'}], missing).status, 'unconfirmed')
})

test('directory navigation uses published same-domain links and a two-page budget', async () => {
  const { directoryLinks } = await import('../server/services/researchService.js')
  const body = '[About](/about)[Investors![Arrow](/icon.svg)](/backers)[Our Team](/people)' +
    '[Founders](https://northstar.example.other.example/founders)[Leadership](javascript:alert)'
  assert.deepEqual(directoryLinks(body, person.website + '/', person.website),
    [person.website + '/people', person.website + '/about'])
  assert.deepEqual(directoryLinks('[Investors![Arrow](/icon.svg)](/backers)', person.website, person.website),
    [person.website + '/backers'])
})

test('product-only search results recover a separate, verifiable staff page without a second search', async () => {
  const { research } = await import('../server/services/researchService.js')
  const { reviewIdentity } = await import('../server/services/identityService.js')
  const employer = { ...person, website: 'https://www.northstar.example' }
  const calls = []
  const paths = []
  const fetcher = async (url, init) => {
    const request = JSON.parse(init.body)
    paths.push(url)
    if (url.endsWith('/search')) return Response.json({ results: [{
      title: 'News', url: person.website + '/news', content: 'Company announcements.',
    }] })
    const root = request.urls.includes(employer.website + '/')
    if (!root) assert.deepEqual(request.urls, [employer.website + '/management', person.website + '/management'])
    return Response.json({ results: request.urls.map(url => ({
      url, raw_content: root ? '[Leadership](/management)' : url.startsWith(employer.website)
        ? 'Navigation only' : 'Meet our founders\n\nMorgan Reed\n\nCo-Founder & CEO',
    })) })
  }
  const result = await research([identityQuery(employer)], employer, {calls, fetcher, config:{TAVILY_API_KEY:'fixture'}}, true)
  const decision = reviewIdentity(employer, result.sources, {status:'unconfirmed',references:[]})
  assert.equal(decision.status,'confirmed')
  assert.equal(paths.filter(url=>url.endsWith('/search')).length,1)
  assert.equal(paths.filter(url=>url.endsWith('/extract')).length,2)
  assert.equal(result.sources.find(s=>s.id===decision.evidence.sourceId).url, person.website + '/management')
})

test('a single official management heading establishes an officer despite a model citation miss', async () => {
  const {reviewIdentity} = await import('../server/services/identityService.js')
  const quote = '## Morgan Reed, Founder, President and CEO'
  const decision = reviewIdentity({...person, title:'Chief Executive Officer'}, [{...staff, content:quote}],
    {status:'unconfirmed',references:[]})
  assert.equal(decision.status,'confirmed')
  assert.equal(decision.evidence.quote,quote)
})
