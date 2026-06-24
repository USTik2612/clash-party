import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import { createSafeVerifyPlan } from './tianti-safe-verify-lib.mjs'

test('safe verify plan keeps local network state untouched by default', () => {
  const plan = createSafeVerifyPlan({
    cwd: 'D:\\project\\VPS\\client-repos\\tianti-clash-party',
    argv: [],
    baseEnv: {
      ELECTRON_RUN_AS_NODE: '1',
      TIANTI_DISABLE_AUTO_CORE_START: 'false',
      TIANTI_DISABLE_SYSTEM_PROXY_SYNC: 'false',
      TIANTI_ALLOW_BLIND_MIHOMO_CLEANUP: 'true',
      TIANTI_ALLOW_PIPE_PROCESS_CLEANUP: 'true'
    },
    sandboxRoot: 'D:\\tmp\\tianti-safe-verify'
  })

  assert.equal(plan.launchSmoke, false)
  assert.equal(plan.env.TIANTI_DISABLE_AUTO_CORE_START, 'true')
  assert.equal(plan.env.TIANTI_DISABLE_SYSTEM_PROXY_SYNC, 'true')
  assert.equal(plan.env.TIANTI_ALLOW_BLIND_MIHOMO_CLEANUP, 'false')
  assert.equal(plan.env.TIANTI_ALLOW_PIPE_PROCESS_CLEANUP, 'false')
  assert.equal(plan.env.ELECTRON_RUN_AS_NODE, undefined)
  assert.equal(plan.env.TIANTI_USER_DATA_DIR, path.join('D:\\tmp\\tianti-safe-verify', 'userdata'))
  assert.equal(plan.env.APPDATA, path.join('D:\\tmp\\tianti-safe-verify', 'appdata'))
  assert.equal(plan.env.LOCALAPPDATA, path.join('D:\\tmp\\tianti-safe-verify', 'localappdata'))
  assert.equal(plan.env.TEMP, path.join('D:\\tmp\\tianti-safe-verify', 'tmp'))
  assert.equal(plan.env.TMP, path.join('D:\\tmp\\tianti-safe-verify', 'tmp'))

  const allArgs = plan.steps.flatMap((step) => [step.command, ...step.args]).join(' ')
  assert.match(allArgs, /test:tianti/)
  assert.match(allArgs, /typecheck/)
  assert.match(allArgs, /electron-vite build/)
  assert.match(allArgs, /safe-smoke\.mjs/)
  assert.equal(allArgs.includes('--launch'), false)
  assert.equal(
    /triggerSysProxy|requestTunPermissions|restartAsAdmin|build:win|build:mac/.test(allArgs),
    false
  )
})

test('safe verify requires an explicit flag before launching the isolated Electron smoke', () => {
  const dryRunPlan = createSafeVerifyPlan({
    cwd: '/repo',
    argv: [],
    baseEnv: {},
    sandboxRoot: '/tmp/safe'
  })
  const launchPlan = createSafeVerifyPlan({
    cwd: '/repo',
    argv: ['--launch-smoke'],
    baseEnv: {},
    sandboxRoot: '/tmp/safe'
  })

  const drySmoke = dryRunPlan.steps.find((step) => step.name === 'safe smoke')
  const launchSmoke = launchPlan.steps.find((step) => step.name === 'safe smoke')

  assert.ok(drySmoke)
  assert.ok(launchSmoke)
  assert.equal(dryRunPlan.launchSmoke, false)
  assert.equal(launchPlan.launchSmoke, true)
  assert.equal(drySmoke.args.includes('--launch'), false)
  assert.equal(launchSmoke.args.includes('--launch'), true)
})

test('safe verify uses the Windows command wrapper when requested', () => {
  const plan = createSafeVerifyPlan({
    cwd: 'D:\\project\\VPS\\client-repos\\tianti-clash-party',
    argv: [],
    baseEnv: {},
    sandboxRoot: 'D:\\tmp\\tianti-safe-verify',
    platform: 'win32'
  })

  assert.equal(plan.steps[0].command, 'cmd.exe')
  assert.equal(plan.steps[1].command, 'cmd.exe')
  assert.equal(plan.steps[2].command, 'cmd.exe')
  assert.deepEqual(plan.steps[0].args.slice(0, 3), ['/d', '/s', '/c'])
})
test('safe verify filters Windows hidden environment keys before spawning children', () => {
  const plan = createSafeVerifyPlan({
    cwd: 'D:\\project\\VPS\\client-repos\\tianti-clash-party',
    argv: [],
    baseEnv: {
      '=C:': 'C:\\Windows',
      Path: 'C:\\Windows\\System32',
      ELECTRON_RUN_AS_NODE: '1'
    },
    sandboxRoot: 'D:\\tmp\\tianti-safe-verify',
    platform: 'win32'
  })

  assert.equal(plan.env['=C:'], undefined)
  assert.equal(plan.env.Path, 'C:\\Windows\\System32')
})
test('safe verify wraps corepack through cmd.exe on Windows', () => {
  const plan = createSafeVerifyPlan({
    cwd: 'D:\\project\\VPS\\client-repos\\tianti-clash-party',
    argv: [],
    baseEnv: { ComSpec: 'C:\\Windows\\System32\\cmd.exe' },
    sandboxRoot: 'D:\\tmp\\tianti-safe-verify',
    platform: 'win32'
  })

  assert.equal(plan.steps[0].command, 'C:\\Windows\\System32\\cmd.exe')
  assert.deepEqual(plan.steps[0].args.slice(0, 3), ['/d', '/s', '/c'])
  assert.match(plan.steps[0].args[3], /^corepack pnpm run test:tianti$/)
})
test('safe verify only applies forced TianTi safety flags to the smoke step', () => {
  const plan = createSafeVerifyPlan({
    cwd: 'D:\\project\\VPS\\client-repos\\tianti-clash-party',
    argv: [],
    baseEnv: {
      Path: 'C:\\Windows\\System32',
      TIANTI_DISABLE_AUTO_CORE_START: 'false',
      TIANTI_DISABLE_SYSTEM_PROXY_SYNC: 'false'
    },
    sandboxRoot: 'D:\\tmp\\tianti-safe-verify',
    platform: 'win32'
  })

  const testStep = plan.steps.find((step) => step.name === 'tianti tests')
  const smokeStep = plan.steps.find((step) => step.name === 'safe smoke')

  assert.equal(testStep.env.TIANTI_DISABLE_AUTO_CORE_START, 'false')
  assert.equal(testStep.env.TIANTI_DISABLE_SYSTEM_PROXY_SYNC, 'false')
  assert.equal(smokeStep.env.TIANTI_DISABLE_AUTO_CORE_START, 'true')
  assert.equal(smokeStep.env.TIANTI_DISABLE_SYSTEM_PROXY_SYNC, 'true')
})
