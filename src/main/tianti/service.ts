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
    | 'getProfile'
    | 'login'
    | 'getConfig'
    | 'getAnnouncements'
    | 'logout'
    | 'createWebHandoff'
    | 'sendEmailCode'
    | 'register'
    | 'resetPassword'
  >
  sessionStore: Pick<FileTianTiSessionStore, 'loadSession' | 'saveSession' | 'clearSession'>
  installManagedProfile: (config: TianTiConfigResponse) => Promise<void>
  startCore?: () => Promise<void>
  appVersion?: string
  now: () => Date
}

const FALLBACK_PUBLIC_PROFILE: TianTiProfileResponse = {
  brand: { name: 'TianTi', accent: '#0e2948', logo: 'Tianti_logo.svg' },
  support: { email: 'ustik261201@gmail.com' },
  version: { current: '1.0.0' },
  urls: {
    portal: 'https://app.tianti.online/',
    register: 'https://app.tianti.online/#/register',
    forgot_password: 'https://app.tianti.online/#/forgetpassword',
    renew: 'https://app.tianti.online/#/plan',
    support: 'https://app.tianti.online/#/dashboard?tianti_contact=1'
  }
}

const RENEWABLE_ACCOUNT_STATUSES = new Set(['no_active_plan', 'plan_expired', 'traffic_exhausted'])

function canSignInWithoutConfig(status: unknown): boolean {
  return typeof status === 'string' && RENEWABLE_ACCOUNT_STATUSES.has(status)
}

function normalizeForgotPasswordUrl(url: string): string {
  try {
    const parsed = new URL(url)
    if (parsed.hash === '#/forget') {
      parsed.hash = '#/forgetpassword'
      return parsed.toString()
    }
  } catch {
    // Keep malformed upstream values untouched so the caller can still decide how to handle them.
  }
  return url
}

function withProfileDefaults(
  profile: TianTiProfileResponse,
  appVersion?: string
): TianTiProfileResponse {
  const localAppVersion = appVersion?.trim()
  return {
    ...FALLBACK_PUBLIC_PROFILE,
    ...profile,
    brand: {
      ...FALLBACK_PUBLIC_PROFILE.brand,
      ...(profile.brand ?? {})
    },
    support: {
      ...FALLBACK_PUBLIC_PROFILE.support,
      ...(profile.support ?? {})
    },
    version: {
      ...FALLBACK_PUBLIC_PROFILE.version,
      ...(profile.version ?? {}),
      ...(localAppVersion ? { current: localAppVersion } : {})
    },
    urls: {
      ...FALLBACK_PUBLIC_PROFILE.urls,
      ...(profile.urls ?? {}),
      forgot_password: normalizeForgotPasswordUrl(
        profile.urls?.forgot_password ?? FALLBACK_PUBLIC_PROFILE.urls.forgot_password
      )
    }
  }
}

function addSeconds(date: Date, seconds: number): string {
  return new Date(date.getTime() + seconds * 1000).toISOString()
}

async function getPublicProfileForSignedOutState(
  gateway: Pick<TianTiGatewayClient, 'getProfile'>,
  appVersion?: string
): Promise<TianTiProfileResponse> {
  try {
    return withProfileDefaults(await gateway.getProfile(), appVersion)
  } catch {
    return withProfileDefaults(FALLBACK_PUBLIC_PROFILE, appVersion)
  }
}

export function createTianTiService(dependencies: TianTiServiceDependencies) {
  async function buildSignedInState(
    profile: TianTiProfileResponse,
    login: Awaited<ReturnType<TianTiServiceDependencies['gateway']['login']>>
  ): Promise<TianTiState> {
    let config: TianTiConfigResponse | null = null
    try {
      config = await dependencies.gateway.getConfig(login.access_token, 'mihomo')
    } catch (error) {
      if (!canSignInWithoutConfig(login.account.status)) {
        throw error
      }
    }

    const announcementPayload = await dependencies.gateway.getAnnouncements(login.access_token)
    const now = dependencies.now()
    const session: TianTiStoredSession = {
      accessToken: login.access_token,
      refreshToken: login.refresh_token,
      expiresAt: addSeconds(now, login.expires_in),
      updatedAt: now.toISOString(),
      profile,
      account: config?.account ?? login.account,
      announcements: announcementPayload.announcements
    }

    await dependencies.sessionStore.saveSession(session)
    if (config) {
      await dependencies.installManagedProfile(config)
      await dependencies.startCore?.()
    }

    return {
      signedIn: true,
      profile,
      session
    }
  }

  return {
    async getState(): Promise<TianTiState> {
      const session = await dependencies.sessionStore.loadSession()
      if (session) {
        const profile = withProfileDefaults(session.profile, dependencies.appVersion)
        return {
          signedIn: true,
          profile,
          session: {
            ...session,
            profile
          }
        }
      }

      return {
        signedIn: false,
        profile: await getPublicProfileForSignedOutState(dependencies.gateway, dependencies.appVersion),
        session: null
      }
    },

    async loginAndInstall(email: string, password: string): Promise<TianTiState> {
      const profile = withProfileDefaults(await dependencies.gateway.getProfile(), dependencies.appVersion)
      const login = await dependencies.gateway.login(email, password)
      return buildSignedInState(profile, login)
    },

    async logout(): Promise<{ ok: true }> {
      const session = await dependencies.sessionStore.loadSession()
      if (session) {
        await dependencies.gateway.logout(session.accessToken)
      }
      await dependencies.sessionStore.clearSession()
      return { ok: true }
    },

    async createWebHandoff(accessToken: string, targetUrl: string): Promise<{ url: string }> {
      const handoff = await dependencies.gateway.createWebHandoff(accessToken, targetUrl)
      return { url: handoff.url }
    },

    async sendEmailCode(email: string): Promise<{ ok?: boolean }> {
      return dependencies.gateway.sendEmailCode(email)
    },

    async register(
      email: string,
      password: string,
      emailCode: string,
      inviteCode?: string
    ): Promise<TianTiState> {
      const profile = await dependencies.gateway.getProfile()
      const normalizedProfile = withProfileDefaults(profile, dependencies.appVersion)
      const login = await dependencies.gateway.register(email, password, emailCode, inviteCode)
      return buildSignedInState(normalizedProfile, login)
    },

    async resetPassword(email: string, password: string, emailCode: string): Promise<{ ok?: boolean }> {
      return dependencies.gateway.resetPassword(email, password, emailCode)
    }
  }
}
