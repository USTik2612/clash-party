import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import test from 'node:test'
import { FileTianTiSessionStore, type TianTiStoredSession } from './session-store'

async function withStore(run: (store: FileTianTiSessionStore, filePath: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), 'tianti-session-'))
  const filePath = join(dir, 'session.json')
  try {
    await run(new FileTianTiSessionStore({ sessionFilePath: filePath }), filePath)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

function createSession(): TianTiStoredSession {
  return {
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
    announcements: [{ title: 'Maintenance', content: 'Tonight' }]
  }
}

test('returns null when no TianTi session file exists', async () => {
  await withStore(async (store) => {
    assert.equal(await store.loadSession(), null)
  })
})

test('saves and loads TianTi session data without password fields', async () => {
  await withStore(async (store, filePath) => {
    await store.saveSession(createSession())

    const loaded = await store.loadSession()
    assert.deepEqual(loaded, createSession())
    assert.equal(/"password"\s*:/.test(JSON.stringify(loaded)), false)
    assert.equal(/"password"\s*:/.test(await readFile(filePath, 'utf8')), false)
  })
})

test('loads TianTi session files written with a UTF-8 BOM', async () => {
  await withStore(async (store, filePath) => {
    await import('node:fs/promises').then(({ writeFile }) =>
      writeFile(filePath, `\uFEFF${JSON.stringify(createSession())}`, 'utf8')
    )

    const loaded = await store.loadSession()

    assert.deepEqual(loaded, createSession())
  })
})

test('rejects accidental password persistence', async () => {
  await withStore(async (store) => {
    const unsafe = { ...createSession(), password: 'secret-password' }

    await assert.rejects(() => store.saveSession(unsafe), {
      message: 'TianTi session must not contain password data'
    })
  })
})

test('clears the stored TianTi session', async () => {
  await withStore(async (store) => {
    await store.saveSession(createSession())
    await store.clearSession()

    assert.equal(await store.loadSession(), null)
  })
})
