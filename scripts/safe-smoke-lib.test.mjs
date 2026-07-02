import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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
  assert.equal(plan.allowCoreStart, false)
  assert.equal(plan.screenshotPath, undefined)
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

test('safe smoke accepts screenshot capture flags for Windows smoke verification', () => {
  const plan = createSafeSmokePlan({
    cwd: '/repo',
    argv: ['--launch', '--allow-core-start', '--screenshot', '/tmp/shot.png', '--screenshot-delay-ms', '2500'],
    baseEnv: {},
    sandboxRoot: '/tmp/tianti-safe-smoke'
  })

  assert.equal(plan.launch, true)
  assert.equal(plan.allowCoreStart, true)
  assert.equal(plan.screenshotPath, '/tmp/shot.png')
  assert.equal(plan.screenshotDelayMs, 2500)
  assert.equal(plan.env.TIANTI_DISABLE_AUTO_CORE_START, 'false')
  assert.equal(plan.env.TIANTI_SMOKE_SCREENSHOT_PATH, '/tmp/shot.png')
  assert.equal(plan.env.TIANTI_SMOKE_SCREENSHOT_DELAY_MS, '2500')
})

test('safe smoke can target an explicit TianTi user data directory for AWS real-network checks', () => {
  const plan = createSafeSmokePlan({
    cwd: '/repo',
    argv: ['--launch', '--allow-core-start', '--user-data-dir', '/tmp/tianti-userdata'],
    baseEnv: {},
    sandboxRoot: '/tmp/tianti-safe-smoke'
  })

  assert.equal(plan.env.TIANTI_USER_DATA_DIR, '/tmp/tianti-userdata')
  assert.equal(plan.userDataDir, '/tmp/tianti-userdata')
})

test('safe smoke CLI launches the built app with the Electron binary', () => {
  const source = readFileSync(new URL('./safe-smoke.mjs', import.meta.url), 'utf8')

  assert.equal(
    source.includes('electronBinary: process.execPath'),
    false,
    'safe-smoke.mjs must not pass the Node executable as the Electron binary'
  )
  assert.match(source, /launchSafeSmoke\(plan\)/)
})
