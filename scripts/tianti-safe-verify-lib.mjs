import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

function hasFlag(argv, flag) {
  return argv.includes(flag)
}

function flagValue(argv, flag) {
  const index = argv.indexOf(flag)
  if (index === -1) return undefined
  const value = argv[index + 1]
  if (!value || value.startsWith('--')) return undefined
  return value
}

function defaultSandboxRoot() {
  return path.join(os.tmpdir(), `tianti-safe-verify-${process.pid}`)
}

function sanitizeEnv(baseEnv) {
  return Object.fromEntries(
    Object.entries(baseEnv).filter(
      ([key, value]) => key && !key.startsWith('=') && value !== undefined
    )
  )
}

function baseRunEnv(baseEnv) {
  const env = sanitizeEnv(baseEnv)

  delete env.ELECTRON_RUN_AS_NODE
  delete env.HTTP_PROXY
  delete env.HTTPS_PROXY
  delete env.ALL_PROXY
  delete env.http_proxy
  delete env.https_proxy
  delete env.all_proxy

  return env
}

function createSafeEnv(baseEnv, sandboxRoot, tmpDir) {
  const env = baseRunEnv(baseEnv)

  env.TIANTI_DISABLE_AUTO_CORE_START = 'true'
  env.TIANTI_ALLOW_BLIND_MIHOMO_CLEANUP = 'false'
  env.TIANTI_ALLOW_PIPE_PROCESS_CLEANUP = 'false'
  env.TIANTI_DISABLE_SYSTEM_PROXY_SYNC = 'true'
  env.APPDATA = path.join(sandboxRoot, 'appdata')
  env.LOCALAPPDATA = path.join(sandboxRoot, 'localappdata')
  env.TIANTI_USER_DATA_DIR = path.join(sandboxRoot, 'userdata')
  env.TEMP = tmpDir
  env.TMP = tmpDir

  return env
}

export function realTunSmokeActions({ baselineIp, outboundIpUrl }) {
  const tunPatch = { tun: { enable: true }, dns: { enable: true } }

  return [
    {
      type: 'invoke',
      channel: 'patchControledMihomoConfig',
      args: [{ mode: 'rule', ...tunPatch }],
      timeoutMs: 20000,
      label: 'enable-rule-tun'
    },
    {
      type: 'invoke',
      channel: 'patchMihomoConfig',
      args: [{ mode: 'rule' }],
      timeoutMs: 10000,
      label: 'patch-rule-mode'
    },
    {
      type: 'waitMs',
      ms: 5000,
      label: 'wait-rule-tun-route'
    },
    {
      type: 'assertInvokePath',
      channel: 'fetchIPInfo',
      args: [outboundIpUrl],
      path: 'ip',
      notEquals: baselineIp,
      timeoutMs: 30000,
      label: 'rule-tun-outbound-ip'
    },
    {
      type: 'invoke',
      channel: 'patchControledMihomoConfig',
      args: [{ mode: 'global', ...tunPatch }],
      timeoutMs: 20000,
      label: 'switch-global-mode'
    },
    {
      type: 'invoke',
      channel: 'patchMihomoConfig',
      args: [{ mode: 'global' }],
      timeoutMs: 10000,
      label: 'patch-global-mode'
    },
    {
      type: 'waitMs',
      ms: 5000,
      label: 'wait-global-tun-route'
    },
    {
      type: 'assertInvokePath',
      channel: 'fetchIPInfo',
      args: [outboundIpUrl],
      path: 'ip',
      notEquals: baselineIp,
      timeoutMs: 30000,
      label: 'global-tun-outbound-ip'
    }
  ]
}

function createCorepackStep({ name, args, platform, env }) {
  if (platform === 'win32') {
    return {
      name,
      command: env.ComSpec || 'cmd.exe',
      args: ['/d', '/s', '/c', ['corepack', ...args].join(' ')],
      env
    }
  }

  return { name, command: 'corepack', args, env }
}

export function createSafeVerifyPlan({
  cwd = process.cwd(),
  argv = [],
  baseEnv = process.env,
  sandboxRoot = flagValue(argv, '--sandbox-root') || defaultSandboxRoot(),
  platform = process.platform
} = {}) {
  const smokeTimeoutMs = Number(flagValue(argv, '--smoke-timeout-ms') || '3000')
  const launchSmoke = hasFlag(argv, '--launch-smoke')
  const realTunOutboundSmoke = hasFlag(argv, '--real-tun-outbound-smoke')
  const baselineIp = flagValue(argv, '--baseline-ip')
  const outboundIpUrl = flagValue(argv, '--outbound-ip-url') || 'https://api.ipify.org?format=json'
  const evidencePath = flagValue(argv, '--evidence') || path.join(sandboxRoot, 'real-tun-outbound.log')
  const realTunUserDataDir = flagValue(argv, '--user-data-dir')
  const tmpDir = path.join(sandboxRoot, 'tmp')
  const commandEnv = baseRunEnv(baseEnv)
  const safeEnv = createSafeEnv(baseEnv, sandboxRoot, tmpDir)

  if (realTunOutboundSmoke && !baselineIp) {
    throw new Error('--baseline-ip is required for --real-tun-outbound-smoke')
  }

  const safeSmokeArgs = ['scripts/safe-smoke.mjs']
  if (launchSmoke) {
    safeSmokeArgs.push('--launch')
  }
  safeSmokeArgs.push('--sandbox-root', sandboxRoot, '--timeout-ms', String(smokeTimeoutMs))

  const realTunSmokeArgs = [
    'scripts/safe-smoke.mjs',
    '--launch',
    '--allow-core-start',
    '--sandbox-root',
    sandboxRoot,
    '--timeout-ms',
    String(Math.max(smokeTimeoutMs, 90000))
  ]
  if (realTunUserDataDir) {
    realTunSmokeArgs.push('--user-data-dir', realTunUserDataDir)
  }

  const realTunEnv = {
    ...safeEnv,
    TIANTI_DISABLE_AUTO_CORE_START: 'false',
    TIANTI_SMOKE_LOG_PATH: evidencePath,
    TIANTI_SMOKE_ACTIONS_JSON: realTunOutboundSmoke
      ? JSON.stringify(realTunSmokeActions({ baselineIp, outboundIpUrl }))
      : undefined
  }

  const steps = [
    createCorepackStep({
      name: 'tianti tests',
      args: ['pnpm', 'run', 'test:tianti'],
      platform,
      env: commandEnv
    }),
    createCorepackStep({
      name: 'typecheck',
      args: ['pnpm', 'run', 'typecheck'],
      platform,
      env: commandEnv
    }),
    createCorepackStep({
      name: 'build',
      args: ['pnpm', 'exec', 'electron-vite', 'build'],
      platform,
      env: commandEnv
    }),
    { name: 'safe smoke', command: process.execPath, args: safeSmokeArgs, env: safeEnv }
  ]

  if (realTunOutboundSmoke) {
    steps.push({
      name: 'real tun outbound smoke',
      command: process.execPath,
      args: realTunSmokeArgs,
      env: realTunEnv
    })
  }

  return {
    cwd,
    launchSmoke,
    realTunOutboundSmoke,
    sandboxRoot,
    smokeTimeoutMs,
    env: realTunOutboundSmoke ? realTunEnv : safeEnv,
    steps
  }
}

export function formatSafeVerifyPlan(plan) {
  return [
    '[safe-verify] TianTi verification plan',
    `[safe-verify] cwd: ${plan.cwd}`,
    `[safe-verify] sandboxRoot: ${plan.sandboxRoot}`,
    `[safe-verify] launchSmoke: ${plan.launchSmoke}`,
    `[safe-verify] realTunOutboundSmoke: ${plan.realTunOutboundSmoke}`,
    `[safe-verify] smokeTimeoutMs: ${plan.smokeTimeoutMs}`,
    '[safe-verify] env: TIANTI_DISABLE_AUTO_CORE_START=true',
    '[safe-verify] env: TIANTI_ALLOW_BLIND_MIHOMO_CLEANUP=false',
    '[safe-verify] env: TIANTI_ALLOW_PIPE_PROCESS_CLEANUP=false',
    '[safe-verify] env: TIANTI_DISABLE_SYSTEM_PROXY_SYNC=true'
  ].join('\n')
}

async function prepareSandbox(plan) {
  await Promise.all([
    mkdir(plan.sandboxRoot, { recursive: true }),
    mkdir(plan.env.APPDATA, { recursive: true }),
    mkdir(plan.env.LOCALAPPDATA, { recursive: true }),
    mkdir(plan.env.TIANTI_USER_DATA_DIR, { recursive: true }),
    mkdir(plan.env.TEMP, { recursive: true })
  ])
}

async function runCommand(step, cwd) {
  return await new Promise((resolve, reject) => {
    const child = spawn(step.command, step.args, {
      cwd,
      env: step.env,
      stdio: 'inherit',
      windowsHide: true
    })

    child.on('error', reject)
    child.on('exit', (code, signal) => {
      resolve({ code, signal })
    })
  })
}

export async function runSafeVerifyPlan(plan) {
  await prepareSandbox(plan)

  for (const step of plan.steps) {
    const result = await runCommand(step, plan.cwd)
    if (result.code !== 0) {
      throw new Error(
        `${step.name} failed with code ${result.code ?? 'null'} signal ${result.signal ?? ''}`
      )
    }
  }
}
