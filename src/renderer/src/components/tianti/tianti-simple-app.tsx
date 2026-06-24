import { Button, Chip, Spinner } from '@heroui/react'
import logo from '@renderer/assets/tianti-logo.svg'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useControledMihomoConfig } from '@renderer/hooks/use-controled-mihomo-config'
import { useGroups } from '@renderer/hooks/use-groups'
import { useTiantiSession } from '@renderer/hooks/use-tianti-session'
import { useTrafficLogger } from '@renderer/hooks/use-traffic-logger'
import { calcTraffic } from '@renderer/utils/calc'
import {
  mihomoChangeProxy,
  mihomoCloseAllConnections,
  patchMihomoConfig,
  triggerSysProxy,
  updateTrayIcon,
  updateTrayIconImmediate
} from '@renderer/utils/ipc'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AiOutlineGlobal } from 'react-icons/ai'
import { FaCircleArrowDown, FaCircleArrowUp } from 'react-icons/fa6'
import { IoClose, IoGitNetworkOutline, IoGlobeOutline, IoLink, IoRefresh } from 'react-icons/io5'
import { MdOpenInNew, MdOutlineDataUsage, MdOutlineSpeed } from 'react-icons/md'
import { DEFAULT_ENABLE_TRAFFIC_LOGGER } from '../../../../shared/appConfig'

const modeOptions: Array<{ key: Extract<OutboundMode, 'rule' | 'global'>; label: string }> = [
  { key: 'rule', label: '规则' },
  { key: 'global', label: '全局' }
]

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function formatDate(value: unknown): string {
  const raw = asString(value)
  if (!raw) return '未开通'

  const date = new Date(raw)
  if (!Number.isFinite(date.getTime())) return '未开通'

  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
}

function formatRemainingDays(value: unknown): string {
  const raw = asString(value)
  if (!raw) return '未开通'

  const time = new Date(raw).getTime()
  if (!Number.isFinite(time)) return '未开通'

  const days = Math.ceil((time - Date.now()) / 86400000)
  if (days <= 0) return '已到期'
  return `剩余 ${days} 天`
}

function statusLabel(value: unknown): string {
  const status = asString(value)
  if (status === 'active') return '可用'
  if (status === 'expired') return '已到期'
  if (status === 'disabled') return '已暂停'
  if (status === 'on_hold') return '待处理'
  return status ?? '同步中'
}

function proxyDelay(proxy: IMihomoProxy | IMihomoGroup): string {
  const last = proxy.history?.[proxy.history.length - 1]?.delay
  if (typeof last !== 'number') return '待测速'
  if (last <= 0) return '不可用'
  return `${last} ms`
}

const TianTiSimpleApp: React.FC = () => {
  const { state, actionLoading, logout, openExternal, refreshState } = useTiantiSession()
  const { appConfig, patchAppConfig } = useAppConfig()
  const { controledMihomoConfig, patchControledMihomoConfig } = useControledMihomoConfig()
  const { groups = [], mutate } = useGroups()
  const [traffic, setTraffic] = useState({ up: 0, down: 0 })
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useTrafficLogger(appConfig?.enableTrafficLogger ?? DEFAULT_ENABLE_TRAFFIC_LOGGER)

  useEffect(() => {
    const handler = (_event: unknown, ...args: unknown[]): void => {
      const info = args[0] as IMihomoTrafficInfo | undefined
      setTraffic({ up: info?.up ?? 0, down: info?.down ?? 0 })
    }

    window.electron.ipcRenderer.on('mihomoTraffic', handler)
    return (): void => {
      window.electron.ipcRenderer.removeListener('mihomoTraffic', handler)
    }
  }, [])

  const account = (state?.session?.account ?? {}) as Record<string, unknown>
  const announcements = state?.session?.announcements ?? []
  const profile = state?.profile
  const sysProxyEnabled = appConfig?.sysProxy?.enable ?? false
  const tunEnabled = controledMihomoConfig?.tun?.enable ?? false
  const activeMode = (controledMihomoConfig?.mode ?? 'rule') as OutboundMode
  const autoCloseConnection = appConfig?.autoCloseConnection ?? true

  const visibleGroups = useMemo(
    () => groups.filter((group) => !group.hidden && group.all.length > 0),
    [groups]
  )

  const usedBytes = asNumber(account.traffic_used_bytes) ?? 0
  const totalBytes = asNumber(account.traffic_total_bytes) ?? 0
  const remainingBytes = asNumber(account.traffic_remaining_bytes)
  const trafficPercent =
    totalBytes > 0 ? Math.min(100, Math.round((usedBytes / totalBytes) * 100)) : 0
  const email = asString(account.email) ?? '已登录'
  const planName = asString(account.plan_name) ?? '未订阅'
  const expireText = formatDate(account.expired_at)
  const remainingTime = formatRemainingDays(account.expired_at)

  const handleConnect = useCallback(async (): Promise<void> => {
    if (!appConfig) return

    const nextEnabled = !sysProxyEnabled
    setBusyKey('connect')
    setMessage(null)
    updateTrayIconImmediate(nextEnabled, tunEnabled)

    try {
      await patchAppConfig({ sysProxy: { enable: nextEnabled } })
      await triggerSysProxy(nextEnabled)
      window.electron.ipcRenderer.send('updateFloatingWindow')
      window.electron.ipcRenderer.send('updateTrayMenu')
    } catch {
      await patchAppConfig({ sysProxy: { enable: sysProxyEnabled } })
      updateTrayIconImmediate(sysProxyEnabled, tunEnabled)
      setMessage('连接状态更新失败，请稍后重试')
    } finally {
      setBusyKey(null)
    }
  }, [appConfig, patchAppConfig, sysProxyEnabled, tunEnabled])

  const handleModeChange = useCallback(
    async (mode: Extract<OutboundMode, 'rule' | 'global'>): Promise<void> => {
      if (mode === activeMode) return

      setBusyKey(`mode-${mode}`)
      setMessage(null)

      try {
        await patchControledMihomoConfig({ mode })
        await patchMihomoConfig({ mode })
        if (autoCloseConnection) {
          await mihomoCloseAllConnections()
        }
        await mutate()
        window.electron.ipcRenderer.send('updateTrayMenu')
        await updateTrayIcon()
      } catch {
        setMessage('模式切换失败，请稍后重试')
      } finally {
        setBusyKey(null)
      }
    },
    [activeMode, autoCloseConnection, mutate, patchControledMihomoConfig]
  )

  const handleProxyChange = useCallback(
    async (groupName: string, proxyName: string): Promise<void> => {
      const key = `proxy-${groupName}-${proxyName}`
      setBusyKey(key)
      setMessage(null)

      try {
        await mihomoChangeProxy(groupName, proxyName)
        if (autoCloseConnection) {
          await mihomoCloseAllConnections()
        }
        await mutate()
      } catch {
        setMessage('节点切换失败，请稍后重试')
      } finally {
        setBusyKey(null)
      }
    },
    [autoCloseConnection, mutate]
  )

  return (
    <div className="h-screen w-full overflow-hidden bg-[#f2f6fb] text-[#10253d] dark:bg-[#07111d] dark:text-[#edf4fb]">
      <div className="grid h-full grid-cols-[280px_minmax(0,1fr)]">
        <aside className="app-drag flex min-h-0 flex-col bg-[#0e2948] px-5 py-6 text-[#eef4fb] shadow-[18px_0_60px_rgba(9,25,43,0.22)]">
          <div className="flex items-center gap-3">
            <span className="flex h-[52px] w-[52px] items-center justify-center rounded-[16px] bg-[#173d66] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] ring-1 ring-white/[0.15]">
              <img src={logo} className="h-full w-full" />
            </span>
            <div className="min-w-0">
              <div className="text-xl font-semibold leading-6">TianTi</div>
              <div className="truncate text-sm text-[#c6d4e3]">跨境网络，快速稳定</div>
            </div>
          </div>

          <div className="mt-8 rounded-[16px] bg-white/[0.08] p-4 ring-1 ring-white/[0.12]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm text-[#bed0df]">当前状态</div>
                <div className="mt-1 text-2xl font-semibold">
                  {sysProxyEnabled ? '已连接' : '未连接'}
                </div>
              </div>
              <Chip color={sysProxyEnabled ? 'success' : 'default'} variant="flat">
                {sysProxyEnabled ? '在线' : '离线'}
              </Chip>
            </div>
            <Button
              className="app-nodrag mt-5 h-12 w-full bg-[#45d4ff] text-[#082036] shadow-[0_12px_28px_rgba(69,212,255,0.26)]"
              startContent={busyKey === 'connect' ? <Spinner size="sm" /> : <IoLink size={18} />}
              isDisabled={!appConfig || busyKey === 'connect'}
              onPress={handleConnect}
            >
              {sysProxyEnabled ? '断开连接' : '一键连接'}
            </Button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-[14px] bg-white/[0.08] p-3 ring-1 ring-white/[0.12]">
              <div className="flex items-center gap-2 text-xs text-[#bed0df]">
                <FaCircleArrowUp />
                UP
              </div>
              <div className="mt-2 text-sm font-semibold">{calcTraffic(traffic.up)}/s</div>
            </div>
            <div className="rounded-[14px] bg-white/[0.08] p-3 ring-1 ring-white/[0.12]">
              <div className="flex items-center gap-2 text-xs text-[#bed0df]">
                <FaCircleArrowDown />
                DOWN
              </div>
              <div className="mt-2 text-sm font-semibold">{calcTraffic(traffic.down)}/s</div>
            </div>
          </div>

          <div className="mt-5 rounded-[16px] bg-white/[0.08] p-3 ring-1 ring-white/[0.12]">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <IoGlobeOutline />
              代理模式
            </div>
            <div className="grid grid-cols-2 gap-2">
              {modeOptions.map((mode) => (
                <Button
                  key={mode.key}
                  size="sm"
                  className={`app-nodrag ${activeMode === mode.key ? 'bg-white text-[#0e2948]' : 'bg-white/10 text-[#dce7f2]'}`}
                  isDisabled={busyKey === `mode-${mode.key}`}
                  onPress={() => handleModeChange(mode.key)}
                >
                  {busyKey === `mode-${mode.key}` ? <Spinner size="sm" /> : mode.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="mt-auto space-y-2 text-xs leading-5 text-[#b9c8d8]">
            <div className="flex items-center gap-2 truncate">
              <AiOutlineGlobal className="shrink-0" />
              <span className="truncate">{email}</span>
            </div>
            <div className="flex items-center gap-2 truncate">
              <IoGitNetworkOutline className="shrink-0" />
              <span className="truncate">{profile?.support.email ?? 'ustik261201@gmail.com'}</span>
            </div>
            <div>Version {profile?.version.current ?? '1.0.0'}</div>
          </div>
        </aside>

        <main className="app-nodrag min-h-0 overflow-y-auto p-6">
          <div className="mx-auto flex max-w-[1180px] flex-col gap-5">
            <header className="app-drag flex items-center justify-between gap-4 rounded-[18px] border border-[#d9e3ef] bg-white/[0.82] px-5 py-4 shadow-[0_16px_46px_rgba(23,61,102,0.08)] backdrop-blur dark:border-[#1e344c] dark:bg-[#0d1b2b]/[0.86]">
              <div>
                <div className="text-sm text-[#617188] dark:text-[#9eb0c5]">欢迎使用 TianTi</div>
                <h1 className="mt-1 text-2xl font-semibold leading-tight">{planName}</h1>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  className="app-nodrag"
                  variant="flat"
                  startContent={<IoRefresh />}
                  isLoading={busyKey === 'refresh'}
                  onPress={async () => {
                    setBusyKey('refresh')
                    await refreshState()
                    await mutate()
                    setBusyKey(null)
                  }}
                >
                  刷新
                </Button>
                <Button
                  size="sm"
                  className="app-nodrag bg-[#0e2948] text-white dark:bg-[#45d4ff] dark:text-[#082036]"
                  startContent={<MdOpenInNew />}
                  isDisabled={!profile?.urls.renew}
                  onPress={() => profile?.urls.renew && openExternal(profile.urls.renew)}
                >
                  续费套餐
                </Button>
                <Button
                  size="sm"
                  className="app-nodrag"
                  variant="light"
                  startContent={<IoClose />}
                  isLoading={actionLoading}
                  onPress={logout}
                >
                  退出
                </Button>
              </div>
            </header>

            {message && (
              <div className="rounded-[14px] border border-[#ffd0d0] bg-[#fff2f2] px-4 py-3 text-sm text-[#a33a3a] dark:border-[#603034] dark:bg-[#2a1115] dark:text-[#ffb9bd]">
                {message}
              </div>
            )}

            <section className="grid grid-cols-[1.05fr_0.95fr] gap-5">
              <div className="rounded-[18px] border border-[#d9e3ef] bg-white p-5 shadow-[0_16px_46px_rgba(23,61,102,0.08)] dark:border-[#1e344c] dark:bg-[#0d1b2b]">
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#607086] dark:text-[#9eb0c5]">
                      <MdOutlineDataUsage />
                      我的订阅情况
                    </div>
                    <div className="mt-2 text-3xl font-semibold leading-tight">{planName}</div>
                  </div>
                  <Chip
                    color={statusLabel(account.status) === '可用' ? 'success' : 'warning'}
                    variant="flat"
                  >
                    {statusLabel(account.status)}
                  </Chip>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-[14px] bg-[#f4f7fb] p-3 dark:bg-[#132437]">
                    <div className="text-xs text-[#718196] dark:text-[#9eb0c5]">到期时间</div>
                    <div className="mt-2 text-sm font-semibold">{expireText}</div>
                  </div>
                  <div className="rounded-[14px] bg-[#f4f7fb] p-3 dark:bg-[#132437]">
                    <div className="text-xs text-[#718196] dark:text-[#9eb0c5]">剩余时间</div>
                    <div className="mt-2 text-sm font-semibold">{remainingTime}</div>
                  </div>
                  <div className="rounded-[14px] bg-[#f4f7fb] p-3 dark:bg-[#132437]">
                    <div className="text-xs text-[#718196] dark:text-[#9eb0c5]">剩余流量</div>
                    <div className="mt-2 text-sm font-semibold">
                      {remainingBytes === undefined ? '同步中' : calcTraffic(remainingBytes)}
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="text-[#607086] dark:text-[#9eb0c5]">已用流量</span>
                    <span className="font-semibold">
                      {calcTraffic(usedBytes)}{' '}
                      {totalBytes > 0 ? `/ ${calcTraffic(totalBytes)}` : ''}
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-[#e7edf5] dark:bg-[#1b3149]">
                    <div
                      className="h-full rounded-full bg-[#45d4ff] transition-[width] duration-300"
                      style={{ width: `${trafficPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-[18px] border border-[#d9e3ef] bg-white p-5 shadow-[0_16px_46px_rgba(23,61,102,0.08)] dark:border-[#1e344c] dark:bg-[#0d1b2b]">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#607086] dark:text-[#9eb0c5]">
                    <IoGlobeOutline />
                    连接情况
                  </div>
                  <Chip color={sysProxyEnabled ? 'success' : 'default'} variant="flat">
                    {sysProxyEnabled ? '系统代理已开启' : '系统代理未开启'}
                  </Chip>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-[14px] bg-[#f4f7fb] p-4 dark:bg-[#132437]">
                    <div className="text-xs text-[#718196] dark:text-[#9eb0c5]">当前模式</div>
                    <div className="mt-2 text-lg font-semibold">
                      {activeMode === 'global'
                        ? '全局模式'
                        : activeMode === 'rule'
                          ? '规则模式'
                          : '直连模式'}
                    </div>
                  </div>
                  <div className="rounded-[14px] bg-[#f4f7fb] p-4 dark:bg-[#132437]">
                    <div className="text-xs text-[#718196] dark:text-[#9eb0c5]">节点组</div>
                    <div className="mt-2 text-lg font-semibold">{visibleGroups.length}</div>
                  </div>
                </div>
                <div className="mt-4 rounded-[14px] bg-[#f4f7fb] p-4 dark:bg-[#132437]">
                  <div className="text-xs text-[#718196] dark:text-[#9eb0c5]">当前节点</div>
                  <div className="mt-2 truncate text-lg font-semibold">
                    {visibleGroups[0]?.now ?? '等待节点同步'}
                  </div>
                </div>
              </div>
            </section>

            <section className="grid grid-cols-[1.15fr_0.85fr] gap-5">
              <div className="rounded-[18px] border border-[#d9e3ef] bg-white p-5 shadow-[0_16px_46px_rgba(23,61,102,0.08)] dark:border-[#1e344c] dark:bg-[#0d1b2b]">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#607086] dark:text-[#9eb0c5]">
                    <IoGitNetworkOutline />
                    节点选择
                  </div>
                  <span className="text-xs text-[#718196] dark:text-[#9eb0c5]">
                    {visibleGroups.length} 个节点组
                  </span>
                </div>

                {visibleGroups.length === 0 ? (
                  <div className="flex h-44 items-center justify-center rounded-[14px] bg-[#f4f7fb] text-sm text-[#718196] dark:bg-[#132437] dark:text-[#9eb0c5]">
                    节点同步中
                  </div>
                ) : (
                  <div className="space-y-4">
                    {visibleGroups.map((group) => (
                      <div
                        key={group.name}
                        className="rounded-[14px] bg-[#f4f7fb] p-4 dark:bg-[#132437]"
                      >
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold">{group.name}</div>
                            <div className="mt-1 truncate text-xs text-[#718196] dark:text-[#9eb0c5]">
                              当前：{group.now}
                            </div>
                          </div>
                          <Chip size="sm" variant="flat">
                            {group.type}
                          </Chip>
                        </div>
                        <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
                          {group.all.slice(0, 6).map((proxy) => {
                            const selected = proxy.name === group.now
                            const key = `proxy-${group.name}-${proxy.name}`
                            return (
                              <Button
                                key={proxy.name}
                                className={`h-auto min-h-12 justify-start rounded-[12px] px-3 py-2 text-left ${selected ? 'bg-[#0e2948] text-white dark:bg-[#45d4ff] dark:text-[#082036]' : 'bg-white text-[#10253d] dark:bg-[#0d1b2b] dark:text-[#edf4fb]'}`}
                                isDisabled={busyKey === key}
                                onPress={() => handleProxyChange(group.name, proxy.name)}
                              >
                                <span className="flex min-w-0 flex-col items-start">
                                  <span className="max-w-full truncate text-sm font-semibold">
                                    {proxy.name}
                                  </span>
                                  <span
                                    className={`mt-1 flex items-center gap-1 text-xs ${selected ? 'opacity-85' : 'text-[#718196] dark:text-[#9eb0c5]'}`}
                                  >
                                    <MdOutlineSpeed />
                                    {busyKey === key ? '切换中' : proxyDelay(proxy)}
                                  </span>
                                </span>
                              </Button>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-[18px] border border-[#d9e3ef] bg-white p-5 shadow-[0_16px_46px_rgba(23,61,102,0.08)] dark:border-[#1e344c] dark:bg-[#0d1b2b]">
                <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#607086] dark:text-[#9eb0c5]">
                  <MdOpenInNew />
                  公告
                </div>
                {announcements.length === 0 ? (
                  <div className="flex h-36 items-center justify-center rounded-[14px] bg-[#f4f7fb] text-sm text-[#718196] dark:bg-[#132437] dark:text-[#9eb0c5]">
                    暂无公告
                  </div>
                ) : (
                  <div className="space-y-3">
                    {announcements.map((announcement, index) => (
                      <article
                        key={`${announcement.title}-${index}`}
                        className="rounded-[14px] bg-[#f4f7fb] p-4 dark:bg-[#132437]"
                      >
                        <h2 className="text-sm font-semibold">{announcement.title}</h2>
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#607086] dark:text-[#b5c4d6]">
                          {announcement.content}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  )
}

export default TianTiSimpleApp
