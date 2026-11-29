import mongoose from 'mongoose'
import { z } from 'zod'

export function readConfig(env = process.env) {
  return z
    .object({
      MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
      DEMO_ACCESS_KEY: z.string().min(16),
      OPENAI_API_KEY: z.string().optional(),
      TAVILY_API_KEY: z.string().optional(),
      OPENAI_MODEL: z.string().min(1).default('gpt-4o-mini'),
      PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    })
    .parse(env)
}

export async function connectDatabase(uri) {
  mongoose.set('bufferCommands', false)
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000, socketTimeoutMS: 20000 })
}
