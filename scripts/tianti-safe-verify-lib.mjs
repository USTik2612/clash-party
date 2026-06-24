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
  const tmpDir = path.join(sandboxRoot, 'tmp')
  const commandEnv = baseRunEnv(baseEnv)
  const safeEnv = createSafeEnv(baseEnv, sandboxRoot, tmpDir)

  const safeSmokeArgs = ['scripts/safe-smoke.mjs']
  if (launchSmoke) {
    safeSmokeArgs.push('--launch')
  }
  safeSmokeArgs.push('--sandbox-root', sandboxRoot, '--timeout-ms', String(smokeTimeoutMs))

  return {
    cwd,
    launchSmoke,
    sandboxRoot,
    smokeTimeoutMs,
    env: safeEnv,
    steps: [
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
  }
}

export function formatSafeVerifyPlan(plan) {
  return [
    '[safe-verify] TianTi verification plan',
    `[safe-verify] cwd: ${plan.cwd}`,
    `[safe-verify] sandboxRoot: ${plan.sandboxRoot}`,
    `[safe-verify] launchSmoke: ${plan.launchSmoke}`,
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
