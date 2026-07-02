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
        forgot_password: 'https://app.tianti.online/#/forgetpassword',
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

test('sends email verification codes through the client auth proxy', async () => {
  const { fetch, calls } = createFetch([{ ok: true }])
  const client = new TianTiGatewayClient({
    baseUrl: 'https://app.tianti.online/',
    platform: 'windows',
    appVersion: '1.0.0',
    deviceName: 'DESKTOP-001',
    fetch
  })

  await client.sendEmailCode('employee@example.com')

  assert.equal(calls[0].url, 'https://app.tianti.online/api/client/v1/auth/send-code')
  assert.equal(calls[0].init?.method, 'POST')
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { email: 'employee@example.com' })
})

test('registers through the client auth proxy with optional invite code', async () => {
  const { fetch, calls } = createFetch([{ ok: true }])
  const client = new TianTiGatewayClient({
    baseUrl: 'https://app.tianti.online/',
    platform: 'windows',
    appVersion: '1.0.0',
    deviceName: 'DESKTOP-001',
    fetch
  })

  await client.register('employee@example.com', 'secret-password', '123456', 'INVITE-123')

  assert.equal(calls[0].url, 'https://app.tianti.online/api/client/v1/auth/register')
  assert.equal(calls[0].init?.method, 'POST')
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
    email: 'employee@example.com',
    password: 'secret-password',
    email_code: '123456',
    invite_code: 'INVITE-123'
  })
})

test('registers through the client auth proxy with a blank invite code when omitted', async () => {
  const { fetch, calls } = createFetch([{ ok: true }])
  const client = new TianTiGatewayClient({
    baseUrl: 'https://app.tianti.online/',
    platform: 'windows',
    appVersion: '1.0.0',
    deviceName: 'DESKTOP-001',
    fetch
  })

  await client.register('employee@example.com', 'secret-password', '123456')

  assert.equal(calls[0].url, 'https://app.tianti.online/api/client/v1/auth/register')
  assert.equal(calls[0].init?.method, 'POST')
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
    email: 'employee@example.com',
    password: 'secret-password',
    email_code: '123456',
    invite_code: ''
  })
})

test('resets password through the client auth proxy', async () => {
  const { fetch, calls } = createFetch([{ ok: true }])
  const client = new TianTiGatewayClient({
    baseUrl: 'https://app.tianti.online/',
    platform: 'windows',
    appVersion: '1.0.0',
    deviceName: 'DESKTOP-001',
    fetch
  })

  await client.resetPassword('employee@example.com', 'new-password', '654321')

  assert.equal(calls[0].url, 'https://app.tianti.online/api/client/v1/auth/reset-password')
  assert.equal(calls[0].init?.method, 'POST')
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
    email: 'employee@example.com',
    password: 'new-password',
    email_code: '654321'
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

test('creates authenticated web handoff with bearer token and target url', async () => {
  const { fetch, calls } = createFetch([
    {
      url: 'https://app.tianti.online/api/client/v1/web-handoff/consume?handoff=sealed&redirect=%2F%23%2Fplan',
      expires_in: 60
    }
  ])
  const client = new TianTiGatewayClient({
    baseUrl: 'https://app.tianti.online',
    platform: 'windows',
    appVersion: '1.0.0',
    deviceName: 'DESKTOP-001',
    fetch
  })

  const handoff = await client.createWebHandoff('access-token', 'https://app.tianti.online/#/plan')

  assert.equal(handoff.expires_in, 60)
  assert.equal(calls[0].url, 'https://app.tianti.online/api/client/v1/web-handoff')
  assert.equal(calls[0].init?.method, 'POST')
  assert.equal((calls[0].init?.headers as Record<string, string>).authorization, 'Bearer access-token')
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), {
    target_url: 'https://app.tianti.online/#/plan'
  })
})

test('throws a Chinese generic error for non-success responses', async () => {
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
    message: '请求失败，请稍后重试'
  })
})

test('throws the gateway validation message for failed auth actions', async () => {
  const fetchImpl = async (): Promise<Response> =>
    jsonResponse(
      {
        code: 'xboard_request_failed',
        message: '邮箱已在系统中存在'
      },
      { status: 400 }
    )
  const client = new TianTiGatewayClient({
    baseUrl: 'https://app.tianti.online',
    platform: 'windows',
    appVersion: '1.0.0',
    deviceName: 'DESKTOP-001',
    fetch: fetchImpl as typeof fetch
  })

  await assert.rejects(() => client.register('employee@example.com', 'secret-password', '123456'), {
    message: '邮箱已在系统中存在'
  })
})
