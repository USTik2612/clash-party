import { join } from 'node:path'
import { hostname } from 'node:os'
import { appendFile } from 'node:fs/promises'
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
import { installManagedProfile, selectManagedProfileWhenAvailable } from './managed-profile'
import { createTianTiService } from './service'
import { FileTianTiCredentialsStore, type TianTiRememberedCredentials } from './credentials-store'
import { FileTianTiSessionStore } from './session-store'
import { shouldStartCoreOnLaunch } from './startup'

function currentPlatform(): TianTiClientPlatform {
  return process.platform === 'darwin' ? 'macos' : 'windows'
}

async function appendSmokeLog(message: string): Promise<void> {
  const smokeLogPath = process.env.TIANTI_SMOKE_LOG_PATH?.trim()
  if (!smokeLogPath) return
  await appendFile(smokeLogPath, `${message}\n`).catch(() => {})
}

function createSessionStore() {
  return new FileTianTiSessionStore({
    sessionFilePath: join(dataDir(), 'tianti-session.json')
  })
}

function createCredentialsStore() {
  return new FileTianTiCredentialsStore({
    credentialsFilePath: join(dataDir(), 'tianti-remembered-credentials.json')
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
    appVersion: app.getVersion(),
    now: () => new Date()
  })
}

export async function tiantiGetState() {
  return createService().getState()
}

export async function tiantiLogin(email: string, password: string) {
  return createService().loginAndInstall(email, password)
}

export async function tiantiSendEmailCode(email: string) {
  return createService().sendEmailCode(email)
}

export async function tiantiRegister(
  email: string,
  password: string,
  emailCode: string,
  inviteCode?: string
) {
  return createService().register(email, password, emailCode, inviteCode)
}

export async function tiantiResetPassword(email: string, password: string, emailCode: string) {
  return createService().resetPassword(email, password, emailCode)
}

export async function tiantiLogout() {
  return createService().logout()
}

export async function tiantiLoadRememberedCredentials() {
  return createCredentialsStore().loadCredentials()
}

export async function tiantiSaveRememberedCredentials(credentials: TianTiRememberedCredentials) {
  await createCredentialsStore().saveCredentials(credentials)
  return { ok: true }
}

export async function tiantiClearRememberedCredentials() {
  await createCredentialsStore().clearCredentials()
  return { ok: true }
}

export async function tiantiOpenExternal(url: string) {
  await appendSmokeLog(`tianti-open-external ${url}`)
  await shell.openExternal(url)
  return { ok: true }
}

export async function tiantiOpenAuthenticatedExternal(url: string) {
  const session = await createSessionStore().loadSession()
  if (!session) {
    await appendSmokeLog(`tianti-open-authenticated-external unsigned ${url}`)
    await shell.openExternal(url)
    return { ok: true }
  }

  let targetUrl = url
  try {
    const handoff = await createService().createWebHandoff(session.accessToken, url)
    targetUrl = handoff.url
    await appendSmokeLog(`tianti-open-authenticated-external handoff ${targetUrl}`)
  } catch (error) {
    await appendSmokeLog(`tianti-open-authenticated-external failed ${url}`)
  }

  try {
    await shell.openExternal(targetUrl)
  } catch (error) {
    await appendSmokeLog(`tianti-open-authenticated-external failed ${targetUrl}`)
  }
  return { ok: true }
}

export async function tiantiShouldStartCoreOnLaunch() {
  await repairManagedProfileSelection()
  return shouldStartCoreOnLaunch(createSessionStore())
}

async function repairManagedProfileSelection(): Promise<void> {
  try {
    const profileConfig = await getProfileConfig(true)
    const repairedProfileConfig = selectManagedProfileWhenAvailable(profileConfig)
    if (repairedProfileConfig.current !== profileConfig.current) {
      await setProfileConfig(repairedProfileConfig)
    }
  } catch {
    // Startup remains fail-closed; missing or corrupt profile config should not start the core.
  }
}
