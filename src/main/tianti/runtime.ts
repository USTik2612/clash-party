import { join } from 'node:path'
import { hostname } from 'node:os'
import { app, shell } from 'electron'
import {
  changeCurrentProfile,
  getProfileConfig,
  setProfileConfig,
  setProfileStr
} from '../config'
import { startCore, initAdminStatus, initCoreWatcher } from '../core/manager'
import { mainWindow } from '../window'
import { dataDir } from '../utils/dirs'
import { TianTiGatewayClient, type TianTiClientPlatform } from './gateway-client'
import { installManagedProfile } from './managed-profile'
import { createTianTiService } from './service'
import { FileTianTiSessionStore } from './session-store'
import { shouldStartCoreOnLaunch } from './startup'

function currentPlatform(): TianTiClientPlatform {
  return process.platform === 'darwin' ? 'macos' : 'windows'
}

function createSessionStore() {
  return new FileTianTiSessionStore({
    sessionFilePath: join(dataDir(), 'tianti-session.json')
  })
}

async function startTianTiCore(): Promise<void> {
  await initAdminStatus()
  initCoreWatcher()
  const startPromises = await startCore()
  mainWindow?.webContents.send('core-started')
  if (startPromises.length > 0) {
    void startPromises[0]
  }
}

function createService() {
  const gateway = new TianTiGatewayClient({
    baseUrl: process.env.TIANTI_GATEWAY_BASE_URL || 'https://app.tianti.online',
    platform: currentPlatform(),
    appVersion: app.getVersion(),
    deviceName: hostname()
  })

  return createTianTiService({
    gateway,
    sessionStore: createSessionStore(),
    installManagedProfile: (config) =>
      installManagedProfile(config, {
        setProfileStr,
        getProfileConfig,
        setProfileConfig,
        changeCurrentProfile
      }),
    startCore: startTianTiCore,
    now: () => new Date()
  })
}

export async function tiantiGetState() {
  return createService().getState()
}

export async function tiantiLogin(email: string, password: string) {
  return createService().loginAndInstall(email, password)
}

export async function tiantiLogout() {
  return createService().logout()
}

export async function tiantiOpenExternal(url: string) {
  await shell.openExternal(url)
  return { ok: true }
}

export async function tiantiShouldStartCoreOnLaunch() {
  return shouldStartCoreOnLaunch(createSessionStore())
}
