import type { TianTiConfigResponse } from './gateway-client'
import { parse, stringify } from '../utils/yaml'

export const TIANTI_MANAGED_PROFILE_ID = 'tianti-managed-profile'
export const TIANTI_DIRECT_RULE = 'DOMAIN-SUFFIX,tianti.online,DIRECT'

export interface ManagedProfileDependencies {
  setProfileStr: (id: string, content: string) => Promise<void>
  getProfileConfig: (force?: boolean) => Promise<IProfileConfig>
  setProfileConfig: (config: IProfileConfig) => Promise<void>
  changeCurrentProfile: (id: string) => Promise<void>
}

export function stripYamlIllegalControlCharacters(content: string): string {
  return content.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
}

export function ensureTiantiDirectRules(content: string): string {
  try {
    const parsed = parse<Record<string, unknown>>(content)
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.rules)) {
      return content
    }

    parsed.rules = [
      TIANTI_DIRECT_RULE,
      ...parsed.rules.filter((rule) => rule !== TIANTI_DIRECT_RULE)
    ]

    return stringify(parsed)
  } catch {
    return content
  }
}

function toUnixSeconds(value: string | null | undefined): number {
  if (!value) return 0
  const time = new Date(value).getTime()
  if (!Number.isFinite(time)) return 0
  return Math.floor(time / 1000)
}

export function buildManagedProfileItem(configResponse: TianTiConfigResponse): IProfileItem {
  const account = configResponse.account
  const used = account.traffic_used_bytes ?? 0
  const total = account.traffic_total_bytes ?? 0

  return {
    id: TIANTI_MANAGED_PROFILE_ID,
    type: 'local',
    name: configResponse.profile_name || 'TianTi',
    updated: new Date(configResponse.updated_at).getTime(),
    extra: {
      upload: 0,
      download: used,
      total,
      expire: toUnixSeconds(account.expired_at)
    }
  }
}

export function upsertManagedProfileItem(
  profileConfig: IProfileConfig,
  managedItem: IProfileItem
): IProfileConfig {
  const items = (profileConfig.items ?? []).filter((item) => item.id !== TIANTI_MANAGED_PROFILE_ID)
  return {
    ...profileConfig,
    current: TIANTI_MANAGED_PROFILE_ID,
    items: [...items, managedItem]
  }
}

export function selectManagedProfileWhenAvailable(profileConfig: IProfileConfig): IProfileConfig {
  const hasManagedProfile = (profileConfig.items ?? []).some(
    (item) => item.id === TIANTI_MANAGED_PROFILE_ID
  )
  if (!hasManagedProfile || profileConfig.current === TIANTI_MANAGED_PROFILE_ID) {
    return JSON.parse(JSON.stringify(profileConfig))
  }

  return {
    ...profileConfig,
    current: TIANTI_MANAGED_PROFILE_ID
  }
}

export async function installManagedProfile(
  configResponse: TianTiConfigResponse,
  dependencies: ManagedProfileDependencies
): Promise<void> {
  const managedItem = buildManagedProfileItem(configResponse)
  await dependencies.setProfileStr(
    TIANTI_MANAGED_PROFILE_ID,
    ensureTiantiDirectRules(stripYamlIllegalControlCharacters(configResponse.config))
  )
  const profileConfig = await dependencies.getProfileConfig(true)
  await dependencies.setProfileConfig(upsertManagedProfileItem(profileConfig, managedItem))
  await dependencies.changeCurrentProfile(TIANTI_MANAGED_PROFILE_ID)
}
