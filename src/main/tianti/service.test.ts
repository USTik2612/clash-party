import assert from 'node:assert/strict'
import test from 'node:test'
import { createTianTiService } from './service'
import type {
  TianTiAnnouncementResponse,
  TianTiConfigResponse,
  TianTiGatewayClient,
  TianTiLoginResponse,
  TianTiProfileResponse
} from './gateway-client'
import type { FileTianTiSessionStore, TianTiStoredSession } from './session-store'

const profile: TianTiProfileResponse = {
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

const loginResponse: TianTiLoginResponse = {
  access_token: 'access-token',
  refresh_token: 'refresh-token',
  expires_in: 3600,
  account: {
    email: 'employee@example.com',
    plan_name: '200GB Monthly',
    traffic_remaining_bytes: 512,
    traffic_used_bytes: 512,
    traffic_total_bytes: 1024,
    expired_at: '2026-07-23T00:00:00.000Z',
    status: 'active'
  }
}

const configResponse: TianTiConfigResponse = {
  format: 'mihomo',
  profile_name: 'Company Access',
  updated_at: '2026-06-23T00:00:00.000Z',
  account: loginResponse.account,
  config: 'proxies: []'
}

const announcements: TianTiAnnouncementResponse = {
  announcements: [{ title: 'Maintenance', content: 'Tonight' }]
}

function createGateway(calls: string[]): Pick<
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
> {
  return {
    async getProfile() {
      calls.push('getProfile')
      return profile
    },
    async login(email: string, password: string) {
      calls.push(`login:${email}:${password}`)
      return loginResponse
    },
    async getConfig(accessToken: string, format = 'mihomo') {
      calls.push(`getConfig:${accessToken}:${format}`)
      return configResponse
    },
    async getAnnouncements(accessToken: string) {
      calls.push(`getAnnouncements:${accessToken}`)
      return announcements
    },
    async logout(accessToken: string) {
      calls.push(`logout:${accessToken}`)
      return { ok: true }
    },
    async createWebHandoff(accessToken: string, targetUrl: string) {
      calls.push(`createWebHandoff:${accessToken}:${targetUrl}`)
      return {
        url: 'https://app.tianti.online/api/client/v1/web-handoff/consume?handoff=sealed',
        expires_in: 60
      }
    },
    async sendEmailCode(email: string) {
      calls.push(`sendEmailCode:${email}`)
      return { ok: true }
    },
    async register(email: string, password: string, emailCode: string, inviteCode?: string) {
      calls.push(`register:${email}:${password}:${emailCode}:${inviteCode ?? ''}`)
      return loginResponse
    },
    async resetPassword(email: string, password: string, emailCode: string) {
      calls.push(`resetPassword:${email}:${password}:${emailCode}`)
      return { ok: true }
    }
  }
}

function createStore(calls: string[]): Pick<
  FileTianTiSessionStore,
  'loadSession' | 'saveSession' | 'clearSession'
> & { saved?: TianTiStoredSession } {
  return {
    saved: undefined,
    async loadSession() {
      calls.push('loadSession')
      return this.saved ?? null
    },
    async saveSession(session) {
      calls.push(`saveSession:${session.accessToken}`)
      this.saved = session
    },
    async clearSession() {
      calls.push('clearSession')
      this.saved = undefined
    }
  }
}

test('logs in, installs config, saves session, and returns safe state', async () => {
  const calls: string[] = []
  const store = createStore(calls)
  const service = createTianTiService({
    gateway: createGateway(calls),
    sessionStore: store,
    installManagedProfile: async (config) => {
      calls.push(`installManagedProfile:${config.config}`)
    },
    startCore: async () => {
      calls.push('startCore')
    },
    now: () => new Date('2026-06-23T00:00:00.000Z')
  })

  const state = await service.loginAndInstall('employee@example.com', 'secret-password')

  assert.deepEqual(calls, [
    'getProfile',
    'login:employee@example.com:secret-password',
    'getConfig:access-token:mihomo',
    'getAnnouncements:access-token',
    'saveSession:access-token',
    'installManagedProfile:proxies: []',
    'startCore'
  ])
  assert.equal(state.signedIn, true)
  assert.equal(state.session?.account.plan_name, '200GB Monthly')
  assert.equal(state.session?.expiresAt, '2026-06-23T01:00:00.000Z')
  assert.equal(JSON.stringify(state).includes('secret-password'), false)
  assert.equal(JSON.stringify(state).includes('subscribe_url'), false)
})

test('fills missing support URL from profile defaults before saving signed-in state', async () => {
  const calls: string[] = []
  const store = createStore(calls)
  const profileWithoutSupportUrl = {
    ...profile,
    urls: {
      portal: profile.urls.portal,
      register: profile.urls.register,
      forgot_password: profile.urls.forgot_password,
      renew: profile.urls.renew
    }
  } as TianTiProfileResponse
  const gateway = {
    ...createGateway(calls),
    async getProfile() {
      calls.push('getProfile')
      return profileWithoutSupportUrl
    }
  }
  const service = createTianTiService({
    gateway,
    sessionStore: store,
    installManagedProfile: async () => {},
    now: () => new Date('2026-06-23T00:00:00.000Z')
  })

  const state = await service.loginAndInstall('employee@example.com', 'secret-password')

  assert.equal(state.profile.urls.support, 'https://app.tianti.online/#/dashboard?tianti_contact=1')
  assert.equal(
    store.saved?.profile.urls.support,
    'https://app.tianti.online/#/dashboard?tianti_contact=1'
  )
})

test('loads existing session for app startup state', async () => {
  const calls: string[] = []
  const store = createStore(calls)
  store.saved = {
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    expiresAt: '2026-06-23T01:00:00.000Z',
    updatedAt: '2026-06-23T00:00:00.000Z',
    profile,
    account: loginResponse.account,
    announcements: announcements.announcements
  }
  const service = createTianTiService({
    gateway: createGateway(calls),
    sessionStore: store,
    installManagedProfile: async () => {},
    now: () => new Date('2026-06-23T00:00:00.000Z')
  })

  const state = await service.getState()

  assert.equal(state.signedIn, true)
  assert.equal(state.session?.accessToken, 'access-token')
  assert.deepEqual(calls, ['loadSession'])
})

test('uses the local app package version instead of stale gateway profile version', async () => {
  const calls: string[] = []
  const store = createStore(calls)
  const service = createTianTiService({
    gateway: createGateway(calls),
    sessionStore: store,
    installManagedProfile: async () => {},
    appVersion: '1.9.6',
    now: () => new Date('2026-06-23T00:00:00.000Z')
  })

  const state = await service.getState()

  assert.equal(state.profile.version.current, '1.9.6')
})

test('normalizes stale gateway forgot password route to the live Xboard route', async () => {
  const calls: string[] = []
  const store = createStore(calls)
  const gateway = {
    ...createGateway(calls),
    async getProfile() {
      calls.push('getProfile')
      return {
        ...profile,
        urls: {
          ...profile.urls,
          forgot_password: 'https://app.tianti.online/#/forget'
        }
      }
    }
  }
  const service = createTianTiService({
    gateway,
    sessionStore: store,
    installManagedProfile: async () => {},
    now: () => new Date('2026-06-23T00:00:00.000Z')
  })

  const state = await service.getState()

  assert.equal(state.profile.urls.forgot_password, 'https://app.tianti.online/#/forgetpassword')
})
test('falls back to local public profile when signed-out profile fetch fails', async () => {
  const calls: string[] = []
  const store = createStore(calls)
  const gateway = {
    ...createGateway(calls),
    async getProfile() {
      calls.push('getProfile')
      throw new Error('profile unavailable')
    }
  }
  const service = createTianTiService({
    gateway,
    sessionStore: store,
    installManagedProfile: async () => {},
    now: () => new Date('2026-06-23T00:00:00.000Z')
  })

  const state = await service.getState()

  assert.equal(state.signedIn, false)
  assert.equal(state.profile.brand.name, 'TianTi')
  assert.equal(state.profile.urls.support, 'https://app.tianti.online/#/dashboard?tianti_contact=1')
  assert.deepEqual(calls, ['loadSession', 'getProfile'])
})

test('logout clears local session and calls gateway when signed in', async () => {
  const calls: string[] = []
  const store = createStore(calls)
  store.saved = {
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    expiresAt: '2026-06-23T01:00:00.000Z',
    updatedAt: '2026-06-23T00:00:00.000Z',
    profile,
    account: loginResponse.account,
    announcements: announcements.announcements
  }
  const service = createTianTiService({
    gateway: createGateway(calls),
    sessionStore: store,
    installManagedProfile: async () => {},
    now: () => new Date('2026-06-23T00:00:00.000Z')
  })

  const result = await service.logout()

  assert.deepEqual(result, { ok: true })
  assert.deepEqual(calls, ['loadSession', 'logout:access-token', 'clearSession'])
})

test('creates a web handoff URL using the signed-in access token only', async () => {
  const calls: string[] = []
  const service = createTianTiService({
    gateway: createGateway(calls),
    sessionStore: createStore(calls),
    installManagedProfile: async () => {},
    now: () => new Date('2026-06-23T00:00:00.000Z')
  })

  const result = await service.createWebHandoff('access-token', 'https://app.tianti.online/#/plan')

  assert.deepEqual(result, {
    url: 'https://app.tianti.online/api/client/v1/web-handoff/consume?handoff=sealed'
  })
  assert.deepEqual(calls, ['createWebHandoff:access-token:https://app.tianti.online/#/plan'])
})

test('exposes auth proxy actions through the service wrapper', async () => {
  const calls: string[] = []
  const service = createTianTiService({
    gateway: createGateway(calls),
    sessionStore: createStore(calls),
    installManagedProfile: async () => {},
    now: () => new Date('2026-06-23T00:00:00.000Z')
  })

  await service.sendEmailCode('employee@example.com')
  await service.register('employee@example.com', 'secret-password', '123456', 'INVITE-123')
  await service.resetPassword('employee@example.com', 'new-password', '654321')

  assert.deepEqual(calls, [
    'sendEmailCode:employee@example.com',
    'getProfile',
    'register:employee@example.com:secret-password:123456:INVITE-123',
    'getConfig:access-token:mihomo',
    'getAnnouncements:access-token',
    'saveSession:access-token',
    'resetPassword:employee@example.com:new-password:654321'
  ])
})

test('logs in renewable accounts without requiring a downloadable proxy config', async () => {
  const calls: string[] = []
  const store = createStore(calls)
  const renewableLogin: TianTiLoginResponse = {
    ...loginResponse,
    account: {
      ...loginResponse.account,
      plan_name: null,
      expired_at: null,
      status: 'no_active_plan'
    }
  }
  const gateway = {
    ...createGateway(calls),
    async login(email: string, password: string) {
      calls.push(`login:${email}:${password}`)
      return renewableLogin
    },
    async getConfig(accessToken: string, format = 'mihomo') {
      calls.push(`getConfig:${accessToken}:${format}`)
      throw new Error('订阅过期请续费')
    }
  }
  const service = createTianTiService({
    gateway,
    sessionStore: store,
    installManagedProfile: async (config) => {
      calls.push(`installManagedProfile:${config.config}`)
    },
    startCore: async () => {
      calls.push('startCore')
    },
    now: () => new Date('2026-06-23T00:00:00.000Z')
  })

  const state = await service.loginAndInstall('employee@example.com', 'secret-password')

  assert.equal(state.signedIn, true)
  assert.equal(state.session?.account.status, 'no_active_plan')
  assert.equal(store.saved?.account.status, 'no_active_plan')
  assert.deepEqual(calls, [
    'getProfile',
    'login:employee@example.com:secret-password',
    'getConfig:access-token:mihomo',
    'getAnnouncements:access-token',
    'saveSession:access-token'
  ])
})

test('registers renewable accounts without requiring a downloadable proxy config', async () => {
  const calls: string[] = []
  const store = createStore(calls)
  const renewableLogin: TianTiLoginResponse = {
    ...loginResponse,
    account: {
      ...loginResponse.account,
      plan_name: null,
      expired_at: null,
      status: 'no_active_plan'
    }
  }
  const gateway = {
    ...createGateway(calls),
    async register(email: string, password: string, emailCode: string, inviteCode?: string) {
      calls.push(`register:${email}:${password}:${emailCode}:${inviteCode ?? ''}`)
      return renewableLogin
    },
    async getConfig(accessToken: string, format = 'mihomo') {
      calls.push(`getConfig:${accessToken}:${format}`)
      throw new Error('订阅过期请续费')
    }
  }
  const service = createTianTiService({
    gateway,
    sessionStore: store,
    installManagedProfile: async (config) => {
      calls.push(`installManagedProfile:${config.config}`)
    },
    startCore: async () => {
      calls.push('startCore')
    },
    now: () => new Date('2026-06-23T00:00:00.000Z')
  })

  const state = await service.register('employee@example.com', 'secret-password', '123456')

  assert.equal(state.signedIn, true)
  assert.equal(state.session?.account.status, 'no_active_plan')
  assert.equal(store.saved?.account.status, 'no_active_plan')
  assert.deepEqual(calls, [
    'getProfile',
    'register:employee@example.com:secret-password:123456:',
    'getConfig:access-token:mihomo',
    'getAnnouncements:access-token',
    'saveSession:access-token'
  ])
})
