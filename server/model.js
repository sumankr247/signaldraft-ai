import mongoose from 'mongoose'
const { Schema } = mongoose
const embed = (fields) => new Schema(fields, { _id: false })
export const stageNames = ['plan', 'search', 'extract', 'verify', 'rank', 'draft']
export const activeStatuses = ['queued', 'running']
const reference = embed({ sourceId: String, quote: String })
const signal = embed({
  sourceId: String,
  quote: String,
  fact: String,
  opportunity: String,
  publicationDate: String,
  productRelevance: Number,
  roleRelevance: Number,
  reasons: [String],
  eligible: Boolean,
  score: Number,
  components: embed({ product: Number, role: Number, credibility: Number, recency: Number }),
})
const run = new Schema(
  {
    prospect: embed({ name: String, title: String, company: String, website: String, product: String }),
    status: { type: String, default: 'queued' },
    reason: String,
    queries: [String],
    stages: [embed({ name: String, status: String, startedAt: Date, finishedAt: Date })],
    sources: [
      embed({
        id: String,
        url: String,
        title: String,
        content: String,
        publicationDate: String,
        queries: [String],
      }),
    ],
    identitySources: [embed({ id: String, url: String, title: String, content: String })],
    identity: embed({ status: String, explanation: String, evidence: reference, references: [reference] }),
    signals: [signal],
    selectedSignal: signal,
    draft: embed({
      subject: String,
      body: String,
      sourceIds: [String],
      revision: Number,
      approvedAt: Date,
    }),
    reviewStatus: { type: String, default: 'unavailable' },
    errors: [embed({ stage: String, code: String, message: String, at: Date })],
    extraction: { type: Schema.Types.Mixed, select: false },
    metadata: embed({
      provider: String,
      retrievedCount: Number,
      uniqueCount: Number,
      model: String,
      policyVersion: String,
      extractedCount: Number,
      providerCalls: [
        embed({
          provider: String,
          stage: String,
          attempts: Number,
          durationMs: Number,
          model: String,
          providerCode: String,
          httpStatus: Number,
          inputTokens: Number,
          outputTokens: Number,
          totalTokens: Number,
          requestId: String,
          outcome: String,
        }),
      ],
    }),
    requestKey: { type: String, select: false },
    owner: { type: String, select: false },
    leaseUntil: { type: Date, select: false },
    finishedAt: Date,
    durationMs: Number,
  },
  { timestamps: true, suppressReservedKeysWarning: true, versionKey: false, collection: 'researchruns' },
)
run.index(
  { requestKey: 1 },
  { unique: true, partialFilterExpression: { requestKey: { $type: 'string' } } },
)
run.index({ createdAt: -1, _id: -1 })
run.index({ status: 1, leaseUntil: 1 })
export const ResearchRun = mongoose.model('ResearchRun', run)
