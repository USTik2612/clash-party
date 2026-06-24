import type { FileTianTiSessionStore } from './session-store'

export async function shouldStartCoreOnLaunch(
  sessionStore: Pick<FileTianTiSessionStore, 'loadSession'>,
  env: Record<string, string | undefined> = process.env
): Promise<boolean> {
  if (env.TIANTI_DISABLE_AUTO_CORE_START === 'true') return false

  try {
    return Boolean(await sessionStore.loadSession())
  } catch {
    return false
  }
}

export function shouldSyncSystemProxyOnLaunch(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.TIANTI_DISABLE_SYSTEM_PROXY_SYNC !== 'true'
}
