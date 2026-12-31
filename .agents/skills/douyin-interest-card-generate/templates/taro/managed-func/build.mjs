import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildManagedFunctions, watchManagedFunctions } from '@open-dy/vibecoding-cli/build/managed-functions'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const context = { root, taroRoot: root, target: 'taro' }
if (process.argv.includes('--watch')) {
  const watcher = await watchManagedFunctions(context)
  const close = async () => { await watcher?.close(); process.exit(0) }
  process.once('SIGINT', close)
  process.once('SIGTERM', close)
} else await buildManagedFunctions(context)
