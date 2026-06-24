import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { createSafeSmokePlan } from './safe-smoke-lib.mjs'

test('safe smoke defaults to dry-run with isolated TianTi runtime env', () => {
  const plan = createSafeSmokePlan({
    cwd: 'D:\\project\\VPS\\client-repos\\tianti-clash-party',
    argv: [],
    baseEnv: {
      ELECTRON_RUN_AS_NODE: '1',
      PATH: 'C:\\Windows\\System32',
      TIANTI_DISABLE_AUTO_CORE_START: 'false'
    },
    sandboxRoot: 'D:\\tmp\\tianti-safe-smoke'
  })

  assert.equal(plan.launch, false)
  assert.equal(plan.timeoutMs, 15000)
  assert.equal(plan.env.TIANTI_DISABLE_AUTO_CORE_START, 'true')
  assert.equal(plan.env.TIANTI_ALLOW_BLIND_MIHOMO_CLEANUP, 'false')
  assert.equal(plan.env.TIANTI_ALLOW_PIPE_PROCESS_CLEANUP, 'false')
  assert.equal(plan.env.TIANTI_DISABLE_SYSTEM_PROXY_SYNC, 'true')
  assert.equal(plan.env.ELECTRON_RUN_AS_NODE, undefined)
  assert.equal(plan.env.APPDATA, path.join('D:\\tmp\\tianti-safe-smoke', 'appdata'))
  assert.equal(plan.env.LOCALAPPDATA, path.join('D:\\tmp\\tianti-safe-smoke', 'localappdata'))
  assert.equal(plan.env.TIANTI_USER_DATA_DIR, path.join('D:\\tmp\\tianti-safe-smoke', 'userdata'))
  assert.equal(plan.env.TEMP, path.join('D:\\tmp\\tianti-safe-smoke', 'tmp'))
  assert.equal(plan.env.TMP, path.join('D:\\tmp\\tianti-safe-smoke', 'tmp'))
})

test('safe smoke requires explicit launch and accepts bounded timeout', () => {
  const plan = createSafeSmokePlan({
    cwd: '/repo',
    argv: ['--launch', '--timeout-ms', '60000'],
    baseEnv: {},
    sandboxRoot: '/tmp/tianti-safe-smoke'
  })

  assert.equal(plan.launch, true)
  assert.equal(plan.timeoutMs, 60000)
  assert.equal(plan.mainEntry, path.join('/repo', 'out', 'main', 'index.js'))
})
