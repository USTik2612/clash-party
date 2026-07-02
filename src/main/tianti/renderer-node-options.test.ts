import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildTiantiNodeOptions,
  formatTiantiNodeStatus,
  getTiantiGlobalProxyName,
  isTiantiDisplayNodeName
} from '../../renderer/src/components/tianti/tianti-node-options'

function proxy(name: string, alive = true): IMihomoProxy {
  return {
    alive,
    extra: {},
    history: alive ? [{ time: '2026-06-27T00:00:00.000Z', delay: 128 }] : [],
    id: name,
    name,
    tfo: false,
    type: 'Vless',
    udp: true,
    uot: false,
    xudp: false,
    mptcp: false,
    smux: false
  }
}

function group(
  name: string,
  all: (IMihomoProxy | IMihomoGroup)[],
  now = 'US1 Pilot',
  type: MihomoGroupType = 'Selector'
): IMihomoMixedGroup {
  return {
    alive: true,
    all,
    extra: {},
    hidden: false,
    history: [],
    icon: '',
    name,
    now,
    tfo: false,
    type,
    udp: true,
    xudp: false
  }
}

test('TianTi node panel hides mihomo groups, direct entries, and subscription metadata', () => {
  const names = [
    'US1 Pilot',
    'DIRECT',
    'REJECT',
    'GLOBAL',
    'TianTi',
    '自动选择',
    '故障转移',
    '剩余流量：100 GB',
    '套餐到期：2026-07-22',
    '距离下次重置剩余：28 天',
    '�?c��?��?�??��?100 GB',
    '��?�ݯ�,?����??��r�?c��?��?24 �c',
    'è·ç¦»ä¸æ¬¡éç½®å©ä½ï¼24 å¤©'
  ]

  assert.deepEqual(
    names.filter(isTiantiDisplayNodeName),
    ['US1 Pilot']
  )
})

test('TianTi node panel deduplicates repeated real nodes across mihomo groups', () => {
  const us1 = proxy('US1 Pilot', true)
  const groups = [
    group('TianTi', [
      proxy('剩余流量：100 GB'),
      proxy('距离下次重置剩余：28 天'),
      proxy('套餐到期：2026-07-22'),
      us1
    ]),
    group('自动选择', [us1], 'US1 Pilot', 'URLTest'),
    group('故障转移', [us1], 'US1 Pilot', 'Fallback'),
    group('GLOBAL', [proxy('DIRECT'), proxy('TianTi'), us1], 'DIRECT')
  ]

  const options = buildTiantiNodeOptions(groups)

  assert.deepEqual(
    options.map((option) => option.proxy.name),
    ['US1 Pilot']
  )
  assert.equal(options[0].groupName, 'TianTi')
  assert.deepEqual(options[0].groupNames, ['TianTi', 'GLOBAL'])
  assert.equal(options[0].selected, true)
})

test('TianTi global mode falls back to the first real GLOBAL node when strategy groups are selected', () => {
  const us1 = proxy('US1 Pilot', true)
  const groups = [
    group('TianTi', [proxy('自动选择'), us1], '自动选择'),
    group('自动选择', [us1], 'US1 Pilot', 'URLTest'),
    group('GLOBAL', [proxy('DIRECT'), proxy('TianTi'), us1], 'DIRECT')
  ]

  const options = buildTiantiNodeOptions(groups)

  assert.equal(options[0].selected, false)
  assert.equal(getTiantiGlobalProxyName(options), 'US1 Pilot')
})

test('TianTi node panel uses simple connection status labels', () => {
  assert.equal(formatTiantiNodeStatus(proxy('US1 Pilot', true)), '正常')
  assert.equal(formatTiantiNodeStatus(proxy('US1 Pilot', false)), '失败')
  assert.equal(
    formatTiantiNodeStatus({
      ...proxy('US1 Pilot', true),
      history: [{ time: '2026-06-27T00:00:00.000Z', delay: 0 }]
    }),
    '失败'
  )
})
