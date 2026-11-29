import mongoose from 'mongoose'
import { readConfig, connectDatabase } from './config.js'
import { ResearchRun } from './model.js'
import { createApp } from './app.js'
import { createWorkflow, interruptRuns } from './services/workflowService.js'

try {
  const config = readConfig()
  await connectDatabase(config.MONGODB_URI)
  await ResearchRun.init()
  await interruptRuns({ leaseUntil: { $lte: new Date() } })
  const workflow = createWorkflow(config)
  const server = createApp(config, workflow).listen(config.PORT, '0.0.0.0', () =>
    console.log('SignalDraft AI listening on port', config.PORT),
  )
  let closing = false
  async function shutdown() {
    if (closing) return
    closing = true
    const deadline = setTimeout(() => process.exit(1), 10000)
    try {
      await new Promise((resolve) => server.close(resolve))
      await workflow.close()
      await mongoose.disconnect()
    } finally {
      clearTimeout(deadline)
      process.exit(0)
    }
  }
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
} catch (error) {
  const fields = error.issues?.map((i) => i.path.join('.')).join(', ')
  console.error(
    fields
      ? 'Invalid environment settings: ' + fields
      : 'Startup failed. Check MongoDB access and server configuration.',
  )
  process.exitCode = 1
}
