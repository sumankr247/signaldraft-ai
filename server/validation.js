import { z } from 'zod'
import { isIP } from 'node:net'

export function publicUrl(value) {
  try {
    const url = new URL(value)
    return (
      ['https:', 'http:'].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !isIP(url.hostname) &&
      /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) &&
      !/\.(localhost|local|internal)$/i.test(url.hostname)
    )
  } catch {
    return false
  }
}
const field = (limit) =>
  z
    .string()
    .trim()
    .min(2)
    .max(limit)
    .regex(/^[^\u0000-\u001f\u007f]+$/)
export const prospectInput = z.strictObject({
  name: field(100),
  title: field(120),
  company: field(120),
  website: z.string().trim().max(500).refine(publicUrl, 'Enter a public http(s) website.'),
  product: z.string().trim().min(10).max(800),
})
export const draftText = z.strictObject({
  subject: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .regex(/^[^\r\n]+$/),
  body: z.string().trim().min(1).max(3500),
})
export const revision = z.number().int().nonnegative()
export const editInput = draftText.extend({ revision })
export const approveInput = z.strictObject({ revision })
export const listInput = z.strictObject({ page: z.coerce.number().int().min(1).max(1000000).default(1) })
export function hostOf(url) {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, '')
}
export function isCompanySite(url, website) {
  const host = hostOf(url),
    companyHost = hostOf(website)
  return host === companyHost || host.endsWith('.' + companyHost)
}

export function hasRole(text, title) {
  const expand = (value) =>
    value
      .toLowerCase()
      .replace(/co[- ]founder/g, 'cofounder')
      .replace(/\bcfo\b/g, 'chief financial officer')
      .replace(/\bceo\b/g, 'chief executive officer')
      .replace(/\bcto\b/g, 'chief technology officer')
      .replace(/\bcoo\b/g, 'chief operating officer')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .split(/\s+/)
  const required = expand(title).filter((word) => !['and', 'of', 'the', 'at'].includes(word))
  const actual = new Set(expand(text))
  return required.length > 0 && required.every((word) => actual.has(word))
}
