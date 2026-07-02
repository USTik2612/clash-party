import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const DEFAULT_TIMEOUT_MS = 15000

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

function parseTimeoutMs(argv) {
  const raw = flagValue(argv, '--timeout-ms')
  if (!raw) return DEFAULT_TIMEOUT_MS

  const value = Number(raw)
  if (!Number.isFinite(value) || value < 1000) {
    throw new Error('--timeout-ms must be a number >= 1000')
  }
  return value
}

function defaultSandboxRoot() {
  return path.join(os.tmpdir(), `tianti-safe-smoke-${process.pid}`)
}

export function createSafeSmokePlan({
  cwd = process.cwd(),
  argv = [],
  baseEnv = process.env,
  sandboxRoot = flagValue(argv, '--sandbox-root') || defaultSandboxRoot()
} = {}) {
  const tmpDir = path.join(sandboxRoot, 'tmp')
  const env = { ...baseEnv }
  const allowCoreStart = hasFlag(argv, '--allow-core-start')
  const screenshotPath = flagValue(argv, '--screenshot')
  const screenshotDelayMs = Number(flagValue(argv, '--screenshot-delay-ms') || '3000')
  const userDataDir = flagValue(argv, '--user-data-dir') || path.join(sandboxRoot, 'userdata')

  delete env.ELECTRON_RUN_AS_NODE

  env.TIANTI_DISABLE_AUTO_CORE_START = allowCoreStart ? 'false' : 'true'
  env.TIANTI_ALLOW_BLIND_MIHOMO_CLEANUP = 'false'
  env.TIANTI_ALLOW_PIPE_PROCESS_CLEANUP = 'false'
  env.TIANTI_DISABLE_SYSTEM_PROXY_SYNC = 'true'
  env.APPDATA = path.join(sandboxRoot, 'appdata')
  env.LOCALAPPDATA = path.join(sandboxRoot, 'localappdata')
  env.TIANTI_USER_DATA_DIR = userDataDir
  env.TEMP = tmpDir
  env.TMP = tmpDir

  if (screenshotPath) {
    env.TIANTI_SMOKE_SCREENSHOT_PATH = screenshotPath
    env.TIANTI_SMOKE_SCREENSHOT_DELAY_MS = String(
      Number.isFinite(screenshotDelayMs) && screenshotDelayMs > 0 ? screenshotDelayMs : 3000
    )
  }

  return {
    cwd,
    launch: hasFlag(argv, '--launch'),
    timeoutMs: parseTimeoutMs(argv),
    sandboxRoot,
    allowCoreStart,
    screenshotPath,
    screenshotDelayMs: Number.isFinite(screenshotDelayMs) ? screenshotDelayMs : 3000,
    appDataDir: env.APPDATA,
    localAppDataDir: env.LOCALAPPDATA,
    userDataDir: env.TIANTI_USER_DATA_DIR,
    tempDir: tmpDir,
    mainEntry: path.join(cwd, 'out', 'main', 'index.js'),
    env
  }
}

export function assertSafeSmokeCanLaunch(plan) {
  if (!existsSync(plan.mainEntry)) {
    throw new Error(
      `Built Electron entry not found: ${plan.mainEntry}\nRun: corepack pnpm exec electron-vite build`
    )
  }
}

export async function prepareSafeSmokeSandbox(plan) {
  await Promise.all([
    mkdir(plan.sandboxRoot, { recursive: true }),
    mkdir(plan.appDataDir, { recursive: true }),
    mkdir(plan.localAppDataDir, { recursive: true }),
    mkdir(plan.tempDir, { recursive: true })
  ])
}

export async function resolveElectronBinary() {
  const electronModule = await import('electron')
  const electronPath = electronModule.default ?? electronModule
  if (typeof electronPath !== 'string') {
    throw new Error('Unable to resolve electron binary path')
  }
  return electronPath
}

export function formatSafeSmokePlan(plan) {
  return [
    '[safe-smoke] TianTi safe smoke plan',
    `[safe-smoke] mode: ${plan.launch ? 'launch' : 'dry-run'}`,
    `[safe-smoke] sandboxRoot: ${plan.sandboxRoot}`,
    `[safe-smoke] allowCoreStart: ${plan.allowCoreStart}`,
    `[safe-smoke] APPDATA: ${plan.appDataDir}`,
    `[safe-smoke] LOCALAPPDATA: ${plan.localAppDataDir}`,
    `[safe-smoke] TIANTI_USER_DATA_DIR: ${plan.userDataDir}`,
    `[safe-smoke] TEMP/TMP: ${plan.tempDir}`,
    plan.screenshotPath ? `[safe-smoke] screenshot: ${plan.screenshotPath}` : null,
    '[safe-smoke] TIANTI_DISABLE_AUTO_CORE_START=true',
    '[safe-smoke] TIANTI_ALLOW_BLIND_MIHOMO_CLEANUP=false',
    '[safe-smoke] TIANTI_ALLOW_PIPE_PROCESS_CLEANUP=false',
    '[safe-smoke] TIANTI_DISABLE_SYSTEM_PROXY_SYNC=true',
    '[safe-smoke] ELECTRON_RUN_AS_NODE removed from child env'
  ]
    .filter(Boolean)
    .join('\n')
}

export async function launchSafeSmoke(plan, { spawnFn = spawn, electronBinary } = {}) {
  await prepareSafeSmokeSandbox(plan)
  assertSafeSmokeCanLaunch(plan)

  const binary = electronBinary ?? (await resolveElectronBinary())

  return await new Promise((resolve, reject) => {
    let timedOut = false
    const child = spawnFn(binary, [plan.mainEntry], {
      cwd: plan.cwd,
      env: plan.env,
      stdio: 'inherit',
      windowsHide: true
    })

    const timer = setTimeout(() => {
      timedOut = true
      child.kill()
    }, plan.timeoutMs)

    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })

    child.on('exit', (code, signal) => {
      clearTimeout(timer)
      resolve({ code, signal, timedOut })
    })
  })
}
