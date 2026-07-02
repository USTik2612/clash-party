import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createSafeVerifyPlan, runSafeVerifyPlan } from './tianti-safe-verify-lib.mjs'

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

test('safe verify can add an explicit real TUN outbound smoke for disposable machines', () => {
  const plan = createSafeVerifyPlan({
    cwd: 'D:\\project\\VPS\\client-repos\\tianti-clash-party',
    argv: [
      '--real-tun-outbound-smoke',
      '--baseline-ip',
      '203.0.113.10',
      '--outbound-ip-url',
      'https://api.ipify.org?format=json',
      '--evidence',
      'D:\\evidence\\tun-outbound.log'
    ],
    baseEnv: {},
    sandboxRoot: 'D:\\tmp\\tianti-real-tun',
    platform: 'win32'
  })

  const realTunStep = plan.steps.find((step) => step.name === 'real tun outbound smoke')

  assert.ok(realTunStep)
  assert.equal(plan.realTunOutboundSmoke, true)
  assert.equal(plan.env.TIANTI_DISABLE_AUTO_CORE_START, 'false')
  assert.equal(plan.env.TIANTI_DISABLE_SYSTEM_PROXY_SYNC, 'true')
  assert.equal(realTunStep.args.includes('--launch'), true)
  assert.equal(realTunStep.args.includes('--allow-core-start'), true)
  assert.equal(realTunStep.args.includes('--timeout-ms'), true)
  assert.equal(realTunStep.env.TIANTI_SMOKE_LOG_PATH, 'D:\\evidence\\tun-outbound.log')
  assert.match(realTunStep.env.TIANTI_SMOKE_ACTIONS_JSON, /"label":"enable-rule-tun"/)
  assert.match(realTunStep.env.TIANTI_SMOKE_ACTIONS_JSON, /"label":"rule-tun-outbound-ip"/)
  assert.match(realTunStep.env.TIANTI_SMOKE_ACTIONS_JSON, /"label":"switch-global-mode"/)
  assert.match(realTunStep.env.TIANTI_SMOKE_ACTIONS_JSON, /"label":"global-tun-outbound-ip"/)
  assert.match(realTunStep.env.TIANTI_SMOKE_ACTIONS_JSON, /"notEquals":"203.0.113.10"/)
  assert.match(realTunStep.env.TIANTI_SMOKE_ACTIONS_JSON, /"https:\/\/api\.ipify\.org\?format=json"/)
})

test('real TUN outbound smoke requires an explicit baseline IP', () => {
  assert.throws(
    () =>
      createSafeVerifyPlan({
        cwd: '/repo',
        argv: ['--real-tun-outbound-smoke'],
        baseEnv: {},
        sandboxRoot: '/tmp/safe'
      }),
    /--baseline-ip is required/
  )
})

test('safe verify runner can execute a bounded child step', async () => {
  const sandboxRoot = path.join(os.tmpdir(), `tianti-safe-runner-${process.pid}`)
  const env = {
    APPDATA: path.join(sandboxRoot, 'appdata'),
    LOCALAPPDATA: path.join(sandboxRoot, 'localappdata'),
    TIANTI_USER_DATA_DIR: path.join(sandboxRoot, 'userdata'),
    TEMP: path.join(sandboxRoot, 'tmp'),
    TMP: path.join(sandboxRoot, 'tmp')
  }

  await runSafeVerifyPlan({
    cwd: process.cwd(),
    sandboxRoot,
    env,
    steps: [
      {
        name: 'bounded node step',
        command: process.execPath,
        args: ['-e', 'process.exit(0)'],
        env: process.env
      }
    ]
  })
})
