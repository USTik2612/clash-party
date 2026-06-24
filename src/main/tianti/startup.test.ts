import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldStartCoreOnLaunch, shouldSyncSystemProxyOnLaunch } from './startup'
import type { FileTianTiSessionStore, TianTiStoredSession } from './session-store'

function createStore(
  session: TianTiStoredSession | null
): Pick<FileTianTiSessionStore, 'loadSession'> {
  return {
    async loadSession() {
      return session
    }
  }
}

const storedSession = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  expiresAt: '2026-07-23T00:00:00.000Z',
  updatedAt: '2026-06-23T00:00:00.000Z',
  profile: {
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
  },
  account: {
    email: 'employee@example.com',
    plan_name: '200GB Monthly',
    traffic_remaining_bytes: 1024,
    expired_at: '2026-07-23T00:00:00.000Z',
    status: 'active'
  },
  announcements: []
} satisfies TianTiStoredSession

test('does not start the network core on launch when no TianTi session exists', async () => {
  assert.equal(await shouldStartCoreOnLaunch(createStore(null)), false)
})

test('starts the network core on launch only when a TianTi session exists', async () => {
  assert.equal(await shouldStartCoreOnLaunch(createStore(storedSession)), true)
})

test('skips the network core on launch when auto start is disabled by env', async () => {
  assert.equal(
    await shouldStartCoreOnLaunch(createStore(storedSession), {
      TIANTI_DISABLE_AUTO_CORE_START: 'true'
    }),
    false
  )
})

test('fails closed when the local TianTi session cannot be read', async () => {
  const store: Pick<FileTianTiSessionStore, 'loadSession'> = {
    async loadSession() {
      throw new Error('corrupt session')
    }
  }

  assert.equal(await shouldStartCoreOnLaunch(store), false)
})
test('skips startup system proxy sync when disabled by safe smoke env', () => {
  assert.equal(
    shouldSyncSystemProxyOnLaunch({
      TIANTI_DISABLE_SYSTEM_PROXY_SYNC: 'true'
    }),
    false
  )
})

test('allows startup system proxy sync by default for normal app launches', () => {
  assert.equal(shouldSyncSystemProxyOnLaunch({}), true)
})
