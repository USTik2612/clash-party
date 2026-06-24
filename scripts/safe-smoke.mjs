import {
  createSafeSmokePlan,
  formatSafeSmokePlan,
  launchSafeSmoke,
  prepareSafeSmokeSandbox
} from './safe-smoke-lib.mjs'

const plan = createSafeSmokePlan({ argv: process.argv.slice(2) })

console.log(formatSafeSmokePlan(plan))

if (!plan.launch) {
  await prepareSafeSmokeSandbox(plan)
  console.log('[safe-smoke] dry-run only. Add --launch to start the built Electron app.')
  process.exit(0)
}

const result = await launchSafeSmoke(plan)

if (result.timedOut) {
  console.log(
    `[safe-smoke] Electron launched for ${plan.timeoutMs}ms and was stopped by the smoke runner.`
  )
  process.exit(0)
}

if (result.code === 0 || result.code === null) {
  console.log('[safe-smoke] Electron exited without a non-zero code.')
  process.exit(0)
}

console.error(`[safe-smoke] Electron exited with code ${result.code} signal ${result.signal ?? ''}`)
process.exit(result.code ?? 1)
