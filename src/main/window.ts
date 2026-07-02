import { join } from 'path'
import { writeFile, appendFile } from 'fs/promises'
import { readFileSync, writeFileSync } from 'fs'
import { app, BrowserWindow, Menu, screen, shell } from 'electron'
import { is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { getAppConfig } from './config'
import { quitWithoutCore, stopCore } from './core/manager'
import { triggerSysProxy } from './sys/sysproxy'
import { hideDockIcon, showDockIcon } from './resolve/tray'
import { dataDir } from './utils/dirs'

interface WindowState {
  width: number
  height: number
  x?: number
  y?: number
  isMaximized?: boolean
}

function loadWindowState(): WindowState {
  try {
    const raw = readFileSync(join(dataDir(), 'window-state.json'), 'utf-8')
    return JSON.parse(raw)
  } catch {
    return { width: 800, height: 600 }
  }
}

function saveWindowState(window: BrowserWindow): void {
  const isMaximized = window.isMaximized()
  const state: WindowState = isMaximized
    ? { ...loadWindowState(), isMaximized: true }
    : { ...window.getContentBounds(), isMaximized: false }
  writeFileSync(join(dataDir(), 'window-state.json'), JSON.stringify(state))
}

function ensureVisibleOnScreen(state: WindowState): WindowState {
  const displays = screen.getAllDisplays()
  const visible = displays.some((d) => {
    const b = d.bounds
    return (
      state.x !== undefined &&
      state.y !== undefined &&
      state.x >= b.x &&
      state.y >= b.y &&
      state.x < b.x + b.width &&
      state.y < b.y + b.height
    )
  })
  return visible ? state : { width: state.width, height: state.height }
}

export let mainWindow: BrowserWindow | null = null
let quitTimeout: NodeJS.Timeout | null = null
let createWindowPromise: Promise<void> | null = null
type AutoQuitWithoutCoreMode = NonNullable<IAppConfig['autoQuitWithoutCoreMode']>
let smokeScreenshotTaken = false

type SmokeAction =
  | {
      type: 'waitMs'
      ms?: number
      label?: string
    }
  | {
      type: 'clickText' | 'assertText'
      text?: string
      timeoutMs?: number
      label?: string
    }
  | {
      type: 'invoke' | 'assertInvokePath'
      channel?:
        | 'getAppConfig'
        | 'getControledMihomoConfig'
        | 'tiantiGetState'
        | 'fetchIPInfo'
        | 'patchControledMihomoConfig'
        | 'patchMihomoConfig'
      args?: unknown[]
      path?: string
      equals?: unknown
      notEquals?: unknown
      timeoutMs?: number
      label?: string
    }

async function appendSmokeLog(message: string): Promise<void> {
  const smokeLogPath = process.env.TIANTI_SMOKE_LOG_PATH?.trim()
  if (!smokeLogPath) return
  await appendFile(smokeLogPath, `${message}\n`).catch(() => {})
}

function safeSmokeJson(value: unknown): string {
  try {
    return JSON.stringify(value)
      .replace(/\s+/g, ' ')
      .slice(0, 1200)
  } catch {
    return '"[unserializable]"'
  }
}

function parseSmokeActions(): SmokeAction[] {
  const raw = process.env.TIANTI_SMOKE_ACTIONS_JSON?.trim()
  if (!raw) return []

  const parsed = JSON.parse(raw) as unknown
  if (!Array.isArray(parsed)) {
    throw new Error('TIANTI_SMOKE_ACTIONS_JSON must be an array')
  }

  return parsed as SmokeAction[]
}

async function runSmokeActions(window: BrowserWindow): Promise<void> {
  const actions = parseSmokeActions()
  if (actions.length === 0) return

  for (const [index, action] of actions.entries()) {
    const label = action.label ?? action.type
    await appendSmokeLog(`smoke-action-start index=${index} type=${action.type} label=${label}`)

    try {
      const result = await window.webContents.executeJavaScript(
        `
          (async () => {
            const action = ${JSON.stringify(action)};
            const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
            const deadline = Date.now() + Math.max(1000, Number(action.timeoutMs || 8000));
            const textOf = (el) => String(el?.innerText || el?.textContent || '').replace(/\\s+/g, ' ').trim();
            const findTextElement = (text) => {
              const candidates = Array.from(document.querySelectorAll('button, [role="button"], a'));
              return candidates.filter((el) => textOf(el).includes(text));
            };
            const isClickableTextElement = (el) => {
              if (!(el instanceof HTMLElement)) return false;
              if ('disabled' in el && el.disabled) return false;
              if (el.getAttribute('aria-disabled') === 'true') return false;
              if (el.closest('[disabled], [aria-disabled="true"]')) return false;
              return true;
            };
            const waitFor = async (predicate) => {
              while (Date.now() < deadline) {
                const value = await predicate();
                if (value) return value;
                await sleep(200);
              }
              throw new Error('timeout');
            };
            const allowedChannels = new Set([
              'getAppConfig',
              'getControledMihomoConfig',
              'tiantiGetState',
              'fetchIPInfo',
              'patchControledMihomoConfig',
              'patchMihomoConfig'
            ]);
            const assertPlainObject = (value, name) => {
              if (!value || typeof value !== 'object' || Array.isArray(value)) {
                throw new Error(name + ' must be an object');
              }
            };
            const assertAllowedKeys = (value, allowed, name) => {
              assertPlainObject(value, name);
              for (const key of Object.keys(value)) {
                if (!allowed.includes(key)) {
                  throw new Error(name + ' key not allowed: ' + key);
                }
              }
            };
            const assertMode = (mode) => {
              if (mode !== undefined && !['rule', 'global'].includes(mode)) {
                throw new Error('mode not allowed');
              }
            };
            const assertBooleanEnable = (value, name) => {
              if (value !== undefined) {
                assertAllowedKeys(value, ['enable'], name);
                if (typeof value.enable !== 'boolean') {
                  throw new Error(name + '.enable must be boolean');
                }
              }
            };
            const sanitizeArgs = () => {
              if (action.channel === 'patchMihomoConfig') {
                const patch = action.args?.[0];
                assertAllowedKeys(patch, ['mode'], 'patchMihomoConfig patch');
                assertMode(patch.mode);
                return [patch];
              }
              if (action.channel === 'patchControledMihomoConfig') {
                const patch = action.args?.[0];
                assertAllowedKeys(
                  patch,
                  ['mode', 'tun', 'dns'],
                  'patchControledMihomoConfig patch'
                );
                assertMode(patch.mode);
                assertBooleanEnable(patch.tun, 'tun');
                assertBooleanEnable(patch.dns, 'dns');
                return [patch];
              }
              return Array.isArray(action.args) ? action.args : [];
            };
            const invokeChannel = async () => {
              if (!allowedChannels.has(action.channel)) {
                throw new Error('invoke channel not allowed');
              }
              return await window.electron.ipcRenderer.invoke(
                action.channel,
                ...sanitizeArgs()
              );
            };
            const valueAtPath = (source, path) => String(path || '')
              .split('.')
              .filter(Boolean)
              .reduce((value, key) => value?.[key], source);
            const sameValue = (actual, expected) => JSON.stringify(actual) === JSON.stringify(expected);
            const hasEquals = Object.prototype.hasOwnProperty.call(action, 'equals');
            const hasNotEquals = Object.prototype.hasOwnProperty.call(action, 'notEquals');

            if (action.type === 'waitMs') {
              const ms = Math.max(0, Math.min(10000, Number(action.ms || 0)));
              await sleep(ms);
              return { waitedMs: ms };
            }

            if (action.type === 'assertText') {
              const text = String(action.text || '');
              if (!text) throw new Error('missing text');
              await waitFor(() => String(document.body?.innerText || '').includes(text));
              return { matchedText: text };
            }

            if (action.type === 'clickText') {
              const text = String(action.text || '');
              if (!text) throw new Error('missing text');
              const element = await waitFor(() => findTextElement(text).find(isClickableTextElement));
              element.click();
              return { clickedText: textOf(element).slice(0, 120) };
            }

            if (action.type === 'invoke') {
              return await invokeChannel();
            }

            if (action.type === 'assertInvokePath') {
              const path = String(action.path || '');
              if (!path) throw new Error('missing path');
              return await waitFor(async () => {
                const result = await invokeChannel();
                const actual = valueAtPath(result, path);
                if (hasEquals && !sameValue(actual, action.equals)) {
                  return false;
                }
                if (hasNotEquals && sameValue(actual, action.notEquals)) {
                  return false;
                }
                if (hasEquals || hasNotEquals) {
                  return { channel: action.channel, path, actual };
                }
                return false;
              });
            }

            throw new Error('unknown action type');
          })()
        `,
        true
      )

      await appendSmokeLog(
        `smoke-action-ok index=${index} type=${action.type} label=${label} result=${safeSmokeJson(
          result
        )}`
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await appendSmokeLog(
        `smoke-action-fail index=${index} type=${action.type} label=${label} message=${message}`
      )
      throw error
    }
  }
}

export async function createWindow(): Promise<void> {
  if (mainWindow && !mainWindow.isDestroyed()) return
  if (createWindowPromise) return createWindowPromise

  createWindowPromise = createWindowInternal().finally(() => {
    createWindowPromise = null
  })
  return createWindowPromise
}

async function createWindowInternal(): Promise<void> {
  const {
    useWindowFrame = false,
    silentStart = false,
    autoQuitWithoutCore = false,
    autoQuitWithoutCoreDelay = 60,
    autoQuitWithoutCoreMode = 'core'
  } = await getAppConfig()

  const savedState = ensureVisibleOnScreen(loadWindowState())

  Menu.setApplicationMenu(null)
  mainWindow = new BrowserWindow({
    minWidth: 800,
    minHeight: 600,
    width: savedState.width,
    height: savedState.height,
    x: savedState.x,
    y: savedState.y,
    show: false,
    frame: useWindowFrame,
    fullscreenable: false,
    titleBarStyle: useWindowFrame ? 'default' : 'hidden',
    titleBarOverlay: useWindowFrame
      ? false
      : {
          height: 49
        },
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon: icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      spellcheck: false,
      sandbox: false,
      devTools: true
    }
  })
  await appendSmokeLog('window-created')

  if (savedState.isMaximized && !silentStart) {
    mainWindow.maximize()
  }

  setupWindowEvents(mainWindow, {
    silentStart,
    autoQuitWithoutCore,
    autoQuitWithoutCoreDelay,
    autoQuitWithoutCoreMode
  })

  if (is.dev) {
    mainWindow.webContents.openDevTools()
  }

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    await appendSmokeLog('load-url')
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    await appendSmokeLog('load-file')
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

interface WindowConfig {
  silentStart: boolean
  autoQuitWithoutCore: boolean
  autoQuitWithoutCoreDelay: number
  autoQuitWithoutCoreMode: AutoQuitWithoutCoreMode
}

function setupWindowEvents(window: BrowserWindow, config: WindowConfig): void {
  const { silentStart, autoQuitWithoutCore, autoQuitWithoutCoreDelay, autoQuitWithoutCoreMode } =
    config

  const armSmokeScreenshot = (): void => {
    const smokeScreenshotPath = process.env.TIANTI_SMOKE_SCREENSHOT_PATH?.trim()
    if (!smokeScreenshotPath) return
    if (smokeScreenshotTaken) {
      void appendSmokeLog('smoke-arm-skipped already-taken')
      return
    }

    smokeScreenshotTaken = true
    const smokeScreenshotDelayMs = Number(process.env.TIANTI_SMOKE_SCREENSHOT_DELAY_MS || '3000')
    void appendSmokeLog(
      `smoke-arm delay=${smokeScreenshotDelayMs} window-destroyed=${window.isDestroyed()}`
    )

    void (async () => {
      await new Promise((resolve) => setTimeout(resolve, smokeScreenshotDelayMs))
      await appendSmokeLog(
        `smoke-timer-fired window-destroyed=${window.isDestroyed()} visible=${
          !window.isDestroyed() && window.isVisible()
        }`
      )
      let exitCode = 0

      try {
        if (!window.isDestroyed()) {
          const smokeLogPath = process.env.TIANTI_SMOKE_LOG_PATH?.trim()
          if (smokeLogPath) {
            await appendFile(smokeLogPath, `capture-start ${new Date().toISOString()}\n`)
          }
          await runSmokeActions(window)
          const pageText = await window.webContents
            .executeJavaScript('document.body?.innerText || ""', true)
            .catch(() => '')
          if (smokeLogPath) {
            await appendFile(
              smokeLogPath,
              `page-text ${String(pageText).replace(/\s+/g, ' ').slice(0, 2000)}\n`
            )
          }
          const image = await window.webContents.capturePage()
          await writeFile(smokeScreenshotPath, image.toPNG())
          if (smokeLogPath) {
            await appendFile(smokeLogPath, `capture-write ${smokeScreenshotPath}\n`)
          }
        } else {
          exitCode = 1
        }
      } catch {
        const smokeLogPath = process.env.TIANTI_SMOKE_LOG_PATH?.trim()
        if (smokeLogPath) {
          await appendFile(smokeLogPath, `capture-failed ${new Date().toISOString()}\n`).catch(() => {})
        }
        exitCode = 1
      } finally {
        const smokeLogPath = process.env.TIANTI_SMOKE_LOG_PATH?.trim()
        if (smokeLogPath) {
          await appendFile(smokeLogPath, `exit ${exitCode}\n`).catch(() => {})
        }
        app.exit(exitCode)
      }
    })()
  }

  window.on('ready-to-show', () => {
    void appendSmokeLog('ready-to-show')
    if (autoQuitWithoutCore && !window.isVisible()) {
      scheduleQuitWithoutCore(autoQuitWithoutCoreDelay, autoQuitWithoutCoreMode)
    }

    // 开发模式下始终显示窗口
    if (!silentStart || is.dev) {
      clearQuitTimeout()
      window.show()
      window.focusOnWebView()
    }
    armSmokeScreenshot()
  })

  window.webContents.once('did-finish-load', () => {
    void appendSmokeLog('did-finish-load')
    armSmokeScreenshot()
  })

  window.webContents.on('did-fail-load', () => {
    void appendSmokeLog('did-fail-load')
    window.webContents.reload()
  })

  window.on('show', () => {
    showDockIcon()
  })

  window.on('close', async (event) => {
    event.preventDefault()
    window.hide()

    const {
      autoQuitWithoutCore = false,
      autoQuitWithoutCoreDelay = 60,
      autoQuitWithoutCoreMode = 'core',
      useDockIcon = true
    } = await getAppConfig()

    if (!useDockIcon) {
      hideDockIcon()
    }

    if (autoQuitWithoutCore) {
      scheduleQuitWithoutCore(autoQuitWithoutCoreDelay, autoQuitWithoutCoreMode)
    }
  })

  window.on('closed', () => {
    if (mainWindow === window) {
      mainWindow = null
    }
  })

  window.on('resized', () => saveWindowState(window))
  window.on('moved', () => saveWindowState(window))
  window.on('maximize', () => saveWindowState(window))
  window.on('unmaximize', () => saveWindowState(window))

  window.on('session-end', async () => {
    await triggerSysProxy(false)
    await stopCore()
  })

  window.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })
}

function scheduleQuitWithoutCore(
  delaySeconds: number,
  mode: AutoQuitWithoutCoreMode = 'core'
): void {
  clearQuitTimeout()
  quitTimeout = setTimeout(async () => {
    if (mode === 'tray') {
      if (mainWindow && !mainWindow.isVisible()) {
        mainWindow.destroy()
        hideDockIcon()
      }
      return
    }

    await quitWithoutCore()
  }, delaySeconds * 1000)
}

export function clearQuitTimeout(): void {
  if (quitTimeout) {
    clearTimeout(quitTimeout)
    quitTimeout = null
  }
}

export function triggerMainWindow(force?: boolean): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    showMainWindow()
    return
  }

  getAppConfig()
    .then(({ triggerMainWindowBehavior = 'toggle' }) => {
      if (force === true || triggerMainWindowBehavior === 'toggle') {
        if (mainWindow?.isVisible()) {
          closeMainWindow()
        } else {
          showMainWindow()
        }
      } else {
        showMainWindow()
      }
    })
    .catch(showMainWindow)
}

export function showMainWindow(): void {
  clearQuitTimeout()

  if (mainWindow && !mainWindow.isDestroyed()) {
    clearQuitTimeout()
    mainWindow.show()
    mainWindow.focusOnWebView()
    return
  }

  void createWindow().then(() => {
    clearQuitTimeout()
    mainWindow?.show()
    mainWindow?.focusOnWebView()
  })
}

export function closeMainWindow(): void {
  mainWindow?.close()
}
