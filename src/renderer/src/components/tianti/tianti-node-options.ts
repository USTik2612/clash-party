export interface TiantiNodeOption {
  groupName: string
  groupNames: string[]
  proxy: IMihomoProxy
  selected: boolean
}

const HIDDEN_NODE_NAMES = new Set(['DIRECT', 'REJECT', 'GLOBAL', 'TianTi', '自动选择', '故障转移'])

const HIDDEN_NODE_PREFIXES = ['剩余流量', '距离下次重置', '套餐到期']
const HIDDEN_NODE_PATTERNS = [
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFFFD]/,
  /\b\d+(?:\.\d+)?\s*(?:GB|MB|TB)\b/i,
  /\d+\s*å¤©/i,
  /\d{4}-\d{2}-\d{2}/
]

function isProxy(proxy: IMihomoProxy | IMihomoGroup): proxy is IMihomoProxy {
  return !('all' in proxy)
}

export function isTiantiDisplayNodeName(name: string): boolean {
  const normalizedName = name.trim()
  if (!normalizedName) return false
  if (HIDDEN_NODE_NAMES.has(normalizedName)) return false
  if (HIDDEN_NODE_PATTERNS.some((pattern) => pattern.test(normalizedName))) return false
  return !HIDDEN_NODE_PREFIXES.some((prefix) => normalizedName.startsWith(prefix))
}

function rankGroup(groupName: string): number {
  if (groupName === 'TianTi') return 0
  if (groupName === 'GLOBAL') return 2
  return 1
}

function canSelectGroup(group: IMihomoMixedGroup): boolean {
  const type = group.type.toLowerCase()
  return group.name === 'GLOBAL' || type === 'selector' || type === 'select'
}

function sortGroupNames(groupNames: string[]): string[] {
  return [...new Set(groupNames)].sort((left, right) => rankGroup(left) - rankGroup(right))
}

export function buildTiantiNodeOptions(groups: IMihomoMixedGroup[]): TiantiNodeOption[] {
  const nodesByName = new Map<string, TiantiNodeOption>()

  for (const group of groups) {
    if (group.hidden || group.all.length === 0 || !canSelectGroup(group)) continue

    for (const proxy of group.all) {
      if (!proxy || !isProxy(proxy) || !isTiantiDisplayNodeName(proxy.name)) continue

      const current = nodesByName.get(proxy.name)
      const groupNames = sortGroupNames([...(current?.groupNames ?? []), group.name])
      const option = {
        groupName: group.name,
        groupNames,
        proxy,
        selected: current?.selected || proxy.name === group.now
      }

      if (!current || rankGroup(group.name) < rankGroup(current.groupName)) {
        nodesByName.set(proxy.name, option)
      } else if (current && option.selected && !current.selected) {
        nodesByName.set(proxy.name, { ...current, groupNames, selected: true })
      } else if (current) {
        nodesByName.set(proxy.name, { ...current, groupNames })
      }
    }
  }

  return [...nodesByName.values()]
}

export function getTiantiGlobalProxyName(options: TiantiNodeOption[]): string | null {
  const selectedGlobalNode = options.find(
    (option) => option.selected && option.groupNames.includes('GLOBAL')
  )
  if (selectedGlobalNode) return selectedGlobalNode.proxy.name

  return options.find((option) => option.groupNames.includes('GLOBAL'))?.proxy.name ?? null
}

export function formatTiantiNodeStatus(proxy: IMihomoProxy): '正常' | '失败' {
  const last = proxy.history?.[proxy.history.length - 1]?.delay
  if (typeof last === 'number' && last <= 0) return '失败'
  return proxy.alive ? '正常' : '失败'
}
