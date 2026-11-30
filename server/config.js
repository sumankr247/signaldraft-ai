import mongoose from 'mongoose'
import { z } from 'zod'

const endpoints = { groq: 'https://api.groq.com/openai/v1', openai: 'https://api.openai.com/v1' }
export function readConfig(env = process.env) {
  const provider = z.enum(['groq', 'openai']).parse(env.LLM_PROVIDER || 'groq')
  const config = z
    .object({
      MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
      DEMO_ACCESS_KEY: z.string().min(16),
      GROQ_API_KEY: z.string().optional(),
      OPENAI_API_KEY: z.string().optional(),
      TAVILY_API_KEY: z.string().optional(),
      PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    })
    .parse(env)
  const keyName = provider === 'groq' ? 'GROQ_API_KEY' : 'OPENAI_API_KEY'
  z.object({ [keyName]: z.string().trim().min(1) }).parse(config)
  // Only the selected provider's official origin may receive its bearer credential.
  const base = (env.LLM_BASE_URL || endpoints[provider]).replace(/\/$/, '')
  z.object({ LLM_BASE_URL: z.literal(endpoints[provider]) }).parse({ LLM_BASE_URL: base })
  return {
    ...config,
    LLM_PROVIDER: provider,
    LLM_BASE_URL: base,
    LLM_MODEL:
      env.LLM_MODEL || (provider === 'groq' ? 'openai/gpt-oss-120b' : env.OPENAI_MODEL || 'gpt-4o-mini'),
  }
}

export async function connectDatabase(uri) {
  mongoose.set('bufferCommands', false)
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000, socketTimeoutMS: 20000 })
}
