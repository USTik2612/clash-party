import type { TianTiConfigResponse } from './gateway-client'

export const TIANTI_MANAGED_PROFILE_ID = 'tianti-managed-profile'

export interface ManagedProfileDependencies {
  setProfileStr: (id: string, content: string) => Promise<void>
  getProfileConfig: (force?: boolean) => Promise<IProfileConfig>
  setProfileConfig: (config: IProfileConfig) => Promise<void>
  changeCurrentProfile: (id: string) => Promise<void>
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
    items: [...items, managedItem]
  }
}

export async function installManagedProfile(
  configResponse: TianTiConfigResponse,
  dependencies: ManagedProfileDependencies
): Promise<void> {
  const managedItem = buildManagedProfileItem(configResponse)
  await dependencies.setProfileStr(TIANTI_MANAGED_PROFILE_ID, configResponse.config)
  const profileConfig = await dependencies.getProfileConfig(true)
  await dependencies.setProfileConfig(upsertManagedProfileItem(profileConfig, managedItem))
  await dependencies.changeCurrentProfile(TIANTI_MANAGED_PROFILE_ID)
}
