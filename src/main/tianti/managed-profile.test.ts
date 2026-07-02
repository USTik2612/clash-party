import assert from 'node:assert/strict'
import test from 'node:test'
import {
  TIANTI_MANAGED_PROFILE_ID,
  buildManagedProfileItem,
  ensureTiantiDirectRules,
  installManagedProfile,
  selectManagedProfileWhenAvailable,
  upsertManagedProfileItem
} from './managed-profile'
import type { TianTiConfigResponse } from './gateway-client'

function createConfigResponse(): TianTiConfigResponse {
  return {
    format: 'mihomo',
    profile_name: 'Company Access',
    updated_at: '2026-06-23T00:00:00.000Z',
    account: {
      email: 'employee@example.com',
      plan_name: '200GB Monthly',
      traffic_remaining_bytes: 512,
      traffic_used_bytes: 512,
      traffic_total_bytes: 1024,
      expired_at: '2026-07-23T00:00:00.000Z',
      status: 'active'
    },
    config: 'proxies: []'
  }
}

test('builds a stable local managed profile item without raw URL fields', () => {
  const item = buildManagedProfileItem(createConfigResponse())

  assert.equal(item.id, TIANTI_MANAGED_PROFILE_ID)
  assert.equal(item.type, 'local')
  assert.equal(item.name, 'Company Access')
  assert.equal(item.url, undefined)
  assert.equal(JSON.stringify(item).includes('subscribe'), false)
  assert.equal(item.extra?.download, 512)
  assert.equal(item.extra?.total, 1024)
  assert.equal(item.extra?.expire, 1784764800)
})

test('replaces only the existing TianTi managed profile item', () => {
  const existing = {
    current: 'other-profile',
    items: [
      { id: 'other-profile', type: 'local', name: 'Other Profile' },
      { id: TIANTI_MANAGED_PROFILE_ID, type: 'local', name: 'Old TianTi' }
    ]
  } as IProfileConfig
  const nextItem = buildManagedProfileItem(createConfigResponse())

  const next = upsertManagedProfileItem(existing, nextItem)

  assert.equal(next.items.length, 2)
  assert.equal(next.items[0].id, 'other-profile')
  assert.equal(next.items[1].name, 'Company Access')
  assert.equal(existing.items[1].name, 'Old TianTi')
})

test('upserts managed profile as the current profile', () => {
  const existing = {
    current: 'default',
    items: [
      { id: 'default', type: 'local', name: 'Empty Profile' },
      { id: 'other-profile', type: 'local', name: 'Other Profile' }
    ]
  } as IProfileConfig
  const nextItem = buildManagedProfileItem(createConfigResponse())

  const next = upsertManagedProfileItem(existing, nextItem)

  assert.equal(next.current, TIANTI_MANAGED_PROFILE_ID)
  assert.equal(next.items.some((item) => item.id === TIANTI_MANAGED_PROFILE_ID), true)
  assert.equal(existing.current, 'default')
})

test('selects an existing managed profile during startup repair', () => {
  const existing = {
    current: 'default',
    items: [
      { id: 'default', type: 'local', name: 'Empty Profile' },
      { id: TIANTI_MANAGED_PROFILE_ID, type: 'local', name: 'Company Access' }
    ]
  } as IProfileConfig

  const next = selectManagedProfileWhenAvailable(existing)

  assert.equal(next.current, TIANTI_MANAGED_PROFILE_ID)
  assert.equal(existing.current, 'default')
})

test('installs managed profile content and switches current profile', async () => {
  const calls: string[] = []
  let profileConfig: IProfileConfig = {
    current: 'other-profile',
    items: [{ id: 'other-profile', type: 'local', name: 'Other Profile' }]
  }

  await installManagedProfile(createConfigResponse(), {
    setProfileStr: async (id, content) => {
      calls.push(`setProfileStr:${id}:${content}`)
    },
    getProfileConfig: async () => profileConfig,
    setProfileConfig: async (next) => {
      profileConfig = next
      calls.push(`setProfileConfig:${next.items.length}`)
    },
    changeCurrentProfile: async (id) => {
      calls.push(`changeCurrentProfile:${id}`)
    }
  })

  assert.deepEqual(calls, [
    `setProfileStr:${TIANTI_MANAGED_PROFILE_ID}:proxies: []`,
    'setProfileConfig:2',
    `changeCurrentProfile:${TIANTI_MANAGED_PROFILE_ID}`
  ])
  assert.equal(profileConfig.items[1].id, TIANTI_MANAGED_PROFILE_ID)
})

test('prepends TianTi service domains as DIRECT before upstream MATCH rules', () => {
  const content = [
    'proxies: []',
    'proxy-groups:',
    '  - name: TianTi',
    '    type: select',
    '    proxies:',
    '      - US1 Pilot',
    'rules:',
    '  - DOMAIN-SUFFIX,google.com,TianTi',
    '  - MATCH,TianTi',
    ''
  ].join('\n')

  const next = ensureTiantiDirectRules(content)
  const rulesStart = next.indexOf('rules:')
  const directRule = next.indexOf('DOMAIN-SUFFIX,tianti.online,DIRECT')
  const googleRule = next.indexOf('DOMAIN-SUFFIX,google.com,TianTi')
  const matchRule = next.indexOf('MATCH,TianTi')

  assert.ok(rulesStart >= 0)
  assert.ok(directRule > rulesStart)
  assert.ok(googleRule > directRule)
  assert.ok(matchRule > googleRule)
})

test('does not duplicate TianTi DIRECT rule when installing managed profile', async () => {
  const calls: string[] = []
  const response = createConfigResponse()
  response.config = [
    'proxies: []',
    'rules:',
    '  - DOMAIN-SUFFIX,tianti.online,DIRECT',
    '  - MATCH,TianTi',
    ''
  ].join('\n')

  await installManagedProfile(response, {
    setProfileStr: async (id, content) => {
      calls.push(`setProfileStr:${id}:${content}`)
    },
    getProfileConfig: async () => ({ items: [] }) as IProfileConfig,
    setProfileConfig: async () => {},
    changeCurrentProfile: async () => {}
  })

  const installedContent = calls[0].slice(`setProfileStr:${TIANTI_MANAGED_PROFILE_ID}:`.length)
  assert.equal(installedContent.match(/DOMAIN-SUFFIX,tianti\.online,DIRECT/g)?.length, 1)
  assert.ok(
    installedContent.indexOf('DOMAIN-SUFFIX,tianti.online,DIRECT') <
      installedContent.indexOf('MATCH,TianTi')
  )
})

test('strips YAML-illegal control characters before installing managed profile content', async () => {
  const calls: string[] = []
  const response = createConfigResponse()
  response.config = 'proxies:\n  - name: "US1\u000f\u008f Pilot"\n\t# tab is allowed\r\n'

  await installManagedProfile(response, {
    setProfileStr: async (id, content) => {
      calls.push(`setProfileStr:${id}:${content}`)
    },
    getProfileConfig: async () => ({ items: [] }) as IProfileConfig,
    setProfileConfig: async () => {},
    changeCurrentProfile: async () => {}
  })

  assert.equal(
    calls[0],
    `setProfileStr:${TIANTI_MANAGED_PROFILE_ID}:proxies:\n  - name: "US1 Pilot"\n\t# tab is allowed\r\n`
  )
})
