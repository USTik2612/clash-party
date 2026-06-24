import type {
  TianTiConfigResponse,
  TianTiGatewayClient,
  TianTiProfileResponse
} from './gateway-client'
import type { FileTianTiSessionStore, TianTiStoredSession } from './session-store'

export interface TianTiSignedInState {
  signedIn: true
  profile: TianTiProfileResponse
  session: TianTiStoredSession
}

export interface TianTiSignedOutState {
  signedIn: false
  profile: TianTiProfileResponse
  session: null
}

export type TianTiState = TianTiSignedInState | TianTiSignedOutState

export interface TianTiServiceDependencies {
  gateway: Pick<
    TianTiGatewayClient,
    'getProfile' | 'login' | 'getConfig' | 'getAnnouncements' | 'logout'
  >
  sessionStore: Pick<FileTianTiSessionStore, 'loadSession' | 'saveSession' | 'clearSession'>
  installManagedProfile: (config: TianTiConfigResponse) => Promise<void>
  startCore?: () => Promise<void>
  now: () => Date
}

const FALLBACK_PUBLIC_PROFILE: TianTiProfileResponse = {
  brand: { name: 'TianTi', accent: '#0e2948', logo: 'Tianti_logo.svg' },
  support: { email: 'ustik261201@gmail.com' },
  version: { current: '1.0.0' },
  urls: {
    portal: 'https://app.tianti.online/',
    register: 'https://app.tianti.online/#/register',
    forgot_password: 'https://app.tianti.online/#/forget',
    renew: 'https://app.tianti.online/#/plan',
    support: 'https://app.tianti.online/#/dashboard?tianti_contact=1'
  }
}

function addSeconds(date: Date, seconds: number): string {
  return new Date(date.getTime() + seconds * 1000).toISOString()
}

async function getPublicProfileForSignedOutState(
  gateway: Pick<TianTiGatewayClient, 'getProfile'>
): Promise<TianTiProfileResponse> {
  try {
    return await gateway.getProfile()
  } catch {
    return FALLBACK_PUBLIC_PROFILE
  }
}

export function createTianTiService(dependencies: TianTiServiceDependencies) {
  return {
    async getState(): Promise<TianTiState> {
      const session = await dependencies.sessionStore.loadSession()
      if (session) {
        return {
          signedIn: true,
          profile: session.profile,
          session
        }
      }

      return {
        signedIn: false,
        profile: await getPublicProfileForSignedOutState(dependencies.gateway),
        session: null
      }
    },

    async loginAndInstall(email: string, password: string): Promise<TianTiState> {
      const profile = await dependencies.gateway.getProfile()
      const login = await dependencies.gateway.login(email, password)
      const config = await dependencies.gateway.getConfig(login.access_token, 'mihomo')
      const announcementPayload = await dependencies.gateway.getAnnouncements(login.access_token)
      const now = dependencies.now()
      const session: TianTiStoredSession = {
        accessToken: login.access_token,
        refreshToken: login.refresh_token,
        expiresAt: addSeconds(now, login.expires_in),
        updatedAt: now.toISOString(),
        profile,
        account: config.account ?? login.account,
        announcements: announcementPayload.announcements
      }

      await dependencies.sessionStore.saveSession(session)
      await dependencies.installManagedProfile(config)
      await dependencies.startCore?.()

      return {
        signedIn: true,
        profile,
        session
      }
    },

    async logout(): Promise<{ ok: true }> {
      const session = await dependencies.sessionStore.loadSession()
      if (session) {
        await dependencies.gateway.logout(session.accessToken)
      }
      await dependencies.sessionStore.clearSession()
      return { ok: true }
    }
  }
}
