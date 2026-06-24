import { Button, Spinner } from '@heroui/react'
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
import { IoClose, IoLink, IoRefresh } from 'react-icons/io5'
import { MdOpenInNew } from 'react-icons/md'
import { TbDeviceIpadHorizontalBolt } from 'react-icons/tb'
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

function formatOptionalDate(value: unknown, fallback = '同步中'): string {
  const raw = asString(value)
  if (!raw) return fallback

  const date = new Date(raw)
  if (!Number.isFinite(date.getTime())) return fallback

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
  if (typeof last !== 'number') return proxy.alive ? '正常' : '不可用'
  if (last <= 0) return '不可用'
  return `${last} ms`
}

function formatUsage(usedBytes: number, totalBytes: number): string {
  if (totalBytes > 0) return `${calcTraffic(usedBytes)}/${calcTraffic(totalBytes)}`
  return `${calcTraffic(usedBytes)}/同步中`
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

  const nodeOptions = useMemo(
    () =>
      visibleGroups.flatMap((group) =>
        group.all.map((proxy) => ({
          groupName: group.name,
          proxy,
          selected: proxy.name === group.now
        }))
      ),
    [visibleGroups]
  )

  const usedBytes = asNumber(account.traffic_used_bytes) ?? 0
  const totalBytes = asNumber(account.traffic_total_bytes) ?? 0
  const trafficPercent =
    totalBytes > 0 ? Math.min(100, Math.round((usedBytes / totalBytes) * 100)) : 0
  const email = asString(account.email) ?? '已登录'
  const planName = asString(account.plan_name) ?? '未订阅'
  const expireText = formatDate(account.expired_at)
  const remainingTime = formatRemainingDays(account.expired_at)
  const resetText = formatOptionalDate(
    account.traffic_reset_at ?? account.reset_at ?? account.next_reset_at
  )
  const accountStatusText = statusLabel(account.status)
  const firstAnnouncement = announcements[0]
  const announcementText = firstAnnouncement
    ? `${firstAnnouncement.title}${firstAnnouncement.content ? `：${firstAnnouncement.content}` : ''}`
    : '暂无公告'
  const currentNode = visibleGroups.find((group) => group.now)?.now ?? '等待节点同步'

  const handleRefresh = useCallback(async (): Promise<void> => {
    setBusyKey('refresh')
    setMessage(null)

    try {
      await refreshState()
      await mutate()
    } catch {
      setMessage('刷新失败，请稍后重试')
    } finally {
      setBusyKey(null)
    }
  }, [mutate, refreshState])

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
      setMessage('系统代理更新失败，请稍后重试')
    } finally {
      setBusyKey(null)
    }
  }, [appConfig, patchAppConfig, sysProxyEnabled, tunEnabled])

  const handleTunToggle = useCallback(async (): Promise<void> => {
    const nextEnabled = !tunEnabled
    setBusyKey('tun')
    setMessage(null)
    updateTrayIconImmediate(sysProxyEnabled, nextEnabled)

    try {
      if (nextEnabled) {
        const hasPermissions = await window.electron.ipcRenderer.invoke(
          'checkMihomoCorePermissions'
        )

        if (!hasPermissions) {
          if (window.electron.process.platform === 'win32') {
            const confirmed = await window.electron.ipcRenderer.invoke('showTunPermissionDialog')
            if (!confirmed) {
              updateTrayIconImmediate(sysProxyEnabled, tunEnabled)
              return
            }
            await window.electron.ipcRenderer.invoke('restartAsAdmin')
            return
          }

          await window.electron.ipcRenderer.invoke('requestTunPermissions')
        }

        await patchControledMihomoConfig({ tun: { enable: nextEnabled }, dns: { enable: true } })
      } else {
        await patchControledMihomoConfig({ tun: { enable: nextEnabled } })
      }

      window.electron.ipcRenderer.send('updateFloatingWindow')
      window.electron.ipcRenderer.send('updateTrayMenu')
      await updateTrayIcon()
    } catch {
      updateTrayIconImmediate(sysProxyEnabled, tunEnabled)
      setMessage('虚拟网卡更新失败，请确认权限后重试')
    } finally {
      setBusyKey(null)
    }
  }, [patchControledMihomoConfig, sysProxyEnabled, tunEnabled])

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

  const toggleClass = (enabled: boolean): string =>
    `flex h-[26px] w-[48px] items-center rounded-full p-[3px] transition ${
      enabled ? 'justify-end bg-[#0e2948]' : 'justify-start bg-[#d9dde5]'
    }`

  return (
    <div className="h-screen w-full overflow-hidden bg-[#eef2f7] text-[#142033]">
      <div className="grid h-full grid-cols-[250px_minmax(0,1fr)]">
        <aside className="app-drag flex min-h-0 flex-col border-r border-[#cfd6df] bg-[#fafbfe] p-2">
          <div className="mb-3 flex items-center gap-2 pl-1">
            <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] border border-[#d5d7cf] bg-[#0e2948] p-[5px] shadow-[0_8px_20px_rgba(14,41,72,0.22)]">
              <img src={logo} className="h-full w-full object-contain" />
            </span>
            <h1 className="m-0 text-[21px] font-semibold leading-7">TianTi</h1>
          </div>

          <div className="mb-2 grid h-9 grid-cols-2 rounded-[16px] border border-[#e1e5ed] bg-white p-1 shadow-[0_6px_12px_rgba(19,32,51,0.05)]">
            {modeOptions.map((mode) => (
              <button
                key={mode.key}
                className={`app-nodrag rounded-[9px] text-sm transition ${
                  activeMode === mode.key
                    ? 'bg-[#0e2948] font-semibold text-[#ede9dc]'
                    : 'text-[#5d6675]'
                }`}
                disabled={busyKey === `mode-${mode.key}`}
                onClick={() => handleModeChange(mode.key)}
              >
                {busyKey === `mode-${mode.key}` ? '切换中' : mode.label}
              </button>
            ))}
          </div>

          <div className="mb-2 grid grid-cols-2 gap-2">
            <button
              className="app-nodrag min-h-[72px] rounded-[13px] border border-[#e1e5ed] bg-white p-[10px] text-left shadow-[0_6px_12px_rgba(19,32,51,0.05)]"
              disabled={!appConfig || busyKey === 'connect'}
              onClick={handleConnect}
            >
              <div className="mb-2 flex items-center justify-between text-[#0e2948]">
                <AiOutlineGlobal className="text-[20px]" />
                <span className={toggleClass(sysProxyEnabled)}>
                  <span className="h-5 w-5 rounded-full bg-white" />
                </span>
              </div>
              <strong className="text-sm">系统代理</strong>
            </button>

            <button
              className="app-nodrag min-h-[72px] rounded-[13px] border border-[#e1e5ed] bg-white p-[10px] text-left shadow-[0_6px_12px_rgba(19,32,51,0.05)]"
              disabled={busyKey === 'tun'}
              onClick={handleTunToggle}
            >
              <div className="mb-2 flex items-center justify-between text-[#0e2948]">
                <TbDeviceIpadHorizontalBolt className="text-[20px]" />
                <span className={toggleClass(tunEnabled)}>
                  <span className="h-5 w-5 rounded-full bg-white" />
                </span>
              </div>
              <strong className="text-sm">虚拟网卡</strong>
            </button>
          </div>

          <section className="mb-2 rounded-[13px] border border-[#e1e5ed] bg-white p-[10px] shadow-[0_6px_12px_rgba(19,32,51,0.05)]">
            <div className="mb-2 flex items-center justify-between gap-2 text-base font-semibold">
              <div className="min-w-0">
                <span className="block truncate">{planName}</span>
                <span className="block text-[11px] font-normal text-[#7d8796]">
                  {accountStatusText}
                </span>
              </div>
              <button
                className="app-nodrag flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#eef3f8] text-[#0e2948]"
                disabled={busyKey === 'refresh'}
                onClick={handleRefresh}
              >
                {busyKey === 'refresh' ? <Spinner size="sm" /> : <IoRefresh />}
              </button>
            </div>
            <div className="mb-2 flex justify-between gap-2 text-[13px]">
              <span className="truncate text-[#ff3855]">{formatUsage(usedBytes, totalBytes)}</span>
              <span className="shrink-0 text-[#273142]">{expireText}</span>
            </div>
            <div className="h-[10px] overflow-hidden rounded-full bg-[#e7eaf0]">
              <div
                className="h-full rounded-full bg-[#16202c] transition-[width] duration-300"
                style={{ width: `${trafficPercent}%` }}
              />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-[#7d8796]">
              <span className="truncate">{remainingTime}</span>
              <span className="truncate text-right">重置: {resetText}</span>
            </div>
          </section>

          <section className="mb-2 grid grid-cols-[1fr_auto] rounded-[13px] border border-[#e1e5ed] bg-white px-[10px] py-2 text-[14px] shadow-[0_6px_12px_rgba(19,32,51,0.05)]">
            <div className="row-span-2 flex items-center gap-2 font-semibold">
              <IoLink className="text-[#0e2948]" />
              <span>连接</span>
            </div>
            <div className="flex items-center justify-end gap-1">
              <span>{calcTraffic(traffic.up)}/s</span>
              <FaCircleArrowUp className="text-[#0e2948]" />
            </div>
            <div className="flex items-center justify-end gap-1">
              <span>{calcTraffic(traffic.down)}/s</span>
              <FaCircleArrowDown className="text-[#0e2948]" />
            </div>
          </section>

          {message && (
            <div className="mb-2 rounded-[10px] border border-[#ffd0d0] bg-[#fff2f2] px-3 py-2 text-xs leading-5 text-[#a33a3a]">
              {message}
            </div>
          )}

          <Button
            className="app-nodrag mb-2 h-9 rounded-[12px] bg-[#0e2948] font-semibold text-[#ede9dc]"
            isDisabled={!profile?.urls.renew}
            startContent={<MdOpenInNew />}
            onPress={() => profile?.urls.renew && openExternal(profile.urls.renew)}
          >
            续费套餐
          </Button>
          <Button
            className="app-nodrag mb-2 h-9 rounded-[12px] bg-[#0e2948] font-semibold text-[#ede9dc]"
            isLoading={actionLoading}
            startContent={<IoClose />}
            onPress={logout}
          >
            退出登录
          </Button>

          <div className="mt-auto px-1 pb-1 text-center text-[12px] leading-5 text-[#8a94a6]">
            <div className="truncate">{email}</div>
            <div className="truncate">
              联系邮箱: {profile?.support.email ?? 'ustik261201@gmail.com'}
            </div>
            <div>版本号: {profile?.version.current ?? '1.0.0'}</div>
          </div>
        </aside>

        <main className="app-nodrag min-h-0 bg-[#f5f6fa]">
          <div className="app-drag flex h-11 items-center gap-3 border-b border-[#dce2ea] bg-white px-3 text-base">
            <b className="shrink-0 pl-1 font-semibold">公告</b>
            <span className="min-w-0 truncate text-sm text-[#ff3855]">{announcementText}</span>
            <div className="ml-auto shrink-0 text-[#3e4653]">- &nbsp; &times;</div>
          </div>

          <div className="m-2 flex h-14 items-center justify-between rounded-[14px] bg-white px-3 text-[#3e4653] shadow-[0_12px_24px_rgba(19,32,51,0.10)]">
            <div className="min-w-0">
              <div className="truncate text-base font-semibold">节点选择</div>
              <div className="mt-0.5 truncate text-xs text-[#7d8796]">
                当前节点: {currentNode} · {activeMode === 'global' ? '全局模式' : '规则模式'}
              </div>
            </div>
            <button
              className="app-nodrag flex h-[30px] w-[30px] items-center justify-center rounded-full bg-[#eef3f8] text-[#0e2948]"
              disabled={busyKey === 'refresh'}
              onClick={handleRefresh}
            >
              {busyKey === 'refresh' ? <Spinner size="sm" /> : <IoRefresh />}
            </button>
          </div>

          <div className="grid max-h-[calc(100vh-116px)] grid-cols-2 gap-2 overflow-y-auto px-2 pb-3">
            {nodeOptions.length === 0 ? (
              <div className="col-span-2 flex h-44 items-center justify-center rounded-[12px] border border-[#e2e6ee] bg-white text-sm text-[#7d8796]">
                节点同步中
              </div>
            ) : (
              nodeOptions.map((node) => {
                const key = `proxy-${node.groupName}-${node.proxy.name}`
                const selected = node.selected
                const alive = node.proxy.alive

                return (
                  <button
                    key={key}
                    className={`app-nodrag flex h-10 min-w-0 items-center justify-between gap-2 rounded-[9px] border px-3 text-left text-base shadow-[0_4px_8px_rgba(19,32,51,0.04)] transition ${
                      selected
                        ? 'border-[#0e2948] bg-[#dfe9f5]'
                        : 'border-[#e2e6ee] bg-white hover:border-[#b9c5d2]'
                    }`}
                    disabled={busyKey === key}
                    onClick={() => handleProxyChange(node.groupName, node.proxy.name)}
                  >
                    <span className="min-w-0 truncate">{node.proxy.name}</span>
                    <span
                      className={`shrink-0 text-sm ${alive ? 'text-[#18c76a]' : 'text-[#ff3855]'}`}
                    >
                      {busyKey === key ? '切换中' : proxyDelay(node.proxy)}
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </main>
      </div>
    </div>
  )
}

export default TianTiSimpleApp
