import {
  createSafeVerifyPlan,
  formatSafeVerifyPlan,
  runSafeVerifyPlan
} from './tianti-safe-verify-lib.mjs'

const plan = createSafeVerifyPlan({ argv: process.argv.slice(2) })
console.log(formatSafeVerifyPlan(plan))

if (process.argv.includes('--plan-only')) {
  process.exit(0)
}

await runSafeVerifyPlan(plan)
console.log('[safe-verify] complete')
