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
    forgot_password: 'https://app.tianti.online/#/forget',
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
  'getProfile' | 'login' | 'getConfig' | 'getAnnouncements' | 'logout'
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
