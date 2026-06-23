import type { FileTianTiSessionStore } from './session-store'

export async function shouldStartCoreOnLaunch(
  sessionStore: Pick<FileTianTiSessionStore, 'loadSession'>
): Promise<boolean> {
  try {
    return Boolean(await sessionStore.loadSession())
  } catch {
    return false
  }
}