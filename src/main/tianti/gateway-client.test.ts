import assert from 'node:assert/strict'
import test from 'node:test'
import { TianTiGatewayClient } from './gateway-client'

type FetchCall = {
  url: string
  init: RequestInit | undefined
}

function jsonResponse(payload: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(payload), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) }
  })
}

function createFetch(payloads: unknown[]): { fetch: typeof fetch; calls: FetchCall[] } {
  const calls: FetchCall[] = []
  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    calls.push({ url: String(input), init })
    const payload = payloads.shift()
    return jsonResponse(payload ?? {})
  }
  return { fetch: fetchImpl as typeof fetch, calls }
}

test('fetches public TianTi client profile', async () => {
  const { fetch, calls } = createFetch([
    {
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
  ])
  const client = new TianTiGatewayClient({
    baseUrl: 'https://app.tianti.online',
    platform: 'windows',
    appVersion: '1.0.0',
    deviceName: 'DESKTOP-001',
    fetch
  })

  const profile = await client.getProfile()

  assert.equal(profile.brand.name, 'TianTi')
  assert.equal(profile.urls.support, 'https://app.tianti.online/#/dashboard?tianti_contact=1')
  assert.equal(calls[0].url, 'https://app.tianti.online/api/client/v1/profile')
  assert.equal(calls[0].init?.method, 'GET')
})

test('posts login payload without persisting password', async () => {
  const { fetch, calls } = createFetch([
    {
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      expires_in: 3600,
      account: {
        email: 'employee@example.com',
        plan_name: '200GB Monthly',
        traffic_remaining_bytes: 100,
        expired_at: '2026-07-23T00:00:00.000Z',
        status: 'active'
      }
    }
  ])
  const client = new TianTiGatewayClient({
    baseUrl: 'https://app.tianti.online/',
    platform: 'windows',
    appVersion: '1.0.0',
    deviceName: 'DESKTOP-001',
    fetch
  })

  const login = await client.login('employee@example.com', 'secret-password')

  assert.equal(login.access_token, 'access-token')
  assert.equal(calls[0].url, 'https://app.tianti.online/api/client/v1/login')
  assert.equal(calls[0].init?.method, 'POST')
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
    email: 'employee@example.com',
    password: 'secret-password',
    platform: 'windows',
    app_version: '1.0.0',
    device_name: 'DESKTOP-001'
  })
})

test('fetches mihomo config with bearer token and hides raw subscription fields', async () => {
  const { fetch, calls } = createFetch([
    {
      format: 'mihomo',
      profile_name: 'Company Access',
      updated_at: '2026-06-23T00:00:00.000Z',
      account: {
        email: 'employee@example.com',
        plan_name: '200GB Monthly',
        traffic_remaining_bytes: 100,
        expired_at: '2026-07-23T00:00:00.000Z',
        status: 'active'
      },
      config: 'proxies: []'
    }
  ])
  const client = new TianTiGatewayClient({
    baseUrl: 'https://app.tianti.online',
    platform: 'windows',
    appVersion: '1.0.0',
    deviceName: 'DESKTOP-001',
    fetch
  })

  const config = await client.getConfig('access-token', 'mihomo')

  assert.equal(config.format, 'mihomo')
  assert.equal(config.config, 'proxies: []')
  assert.equal('subscribe_url' in config, false)
  assert.equal(
    calls[0].url,
    'https://app.tianti.online/api/client/v1/config?platform=windows&format=mihomo'
  )
  assert.equal((calls[0].init?.headers as Record<string, string>).authorization, 'Bearer access-token')
})

test('throws a generic error for non-success responses', async () => {
  const calls: FetchCall[] = []
  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    calls.push({ url: String(input), init })
    return jsonResponse({ message: 'upstream internal detail' }, { status: 401 })
  }
  const client = new TianTiGatewayClient({
    baseUrl: 'https://app.tianti.online',
    platform: 'windows',
    appVersion: '1.0.0',
    deviceName: 'DESKTOP-001',
    fetch: fetchImpl as typeof fetch
  })

  await assert.rejects(() => client.login('employee@example.com', 'bad-password'), {
    message: 'Gateway request failed'
  })
})
