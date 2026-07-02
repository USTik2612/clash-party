import { Button, Spinner } from '@heroui/react'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useControledMihomoConfig } from '@renderer/hooks/use-controled-mihomo-config'
import { useGroups } from '@renderer/hooks/use-groups'
import { useTiantiSession } from '@renderer/hooks/use-tianti-session'
import { useTrafficLogger } from '@renderer/hooks/use-traffic-logger'
import { calcTraffic } from '@renderer/utils/calc'
import {
  mihomoChangeProxy,
  mihomoCloseAllConnections,
  mihomoProxyDelay,
  triggerSysProxy,
  updateTrayIcon,
  updateTrayIconImmediate
} from '@renderer/utils/ipc'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AiOutlineGlobal, AiOutlineLogout, AiOutlinePayCircle } from 'react-icons/ai'
import { FaCircleArrowDown, FaCircleArrowUp } from 'react-icons/fa6'
import { IoLink, IoRefresh } from 'react-icons/io5'
import { MdOpenInNew, MdOutlineContactPhone } from 'react-icons/md'
import { TbDeviceIpadHorizontalBolt } from 'react-icons/tb'
import { DEFAULT_ENABLE_TRAFFIC_LOGGER } from '../../../../shared/appConfig'
import {
  buildTiantiNodeOptions,
  formatTiantiNodeStatus,
  getTiantiGlobalProxyName
} from './tianti-node-options'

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

function formatAccountExpiry(account: Record<string, unknown>): string {
  if (
    account.status === 'no_active_plan' ||
    account.status === 'plan_expired' ||
    account.status === 'traffic_exhausted'
  ) {
    return '订阅过期请续费'
  }
  return formatDate(account.expired_at)
}

function formatUsage(usedBytes: number, totalBytes: number): string {
  if (totalBytes > 0) return `${calcTraffic(usedBytes)}/${calcTraffic(totalBytes)}`
  return `${calcTraffic(usedBytes)}/同步中`
}

const TianTiSimpleApp: React.FC = () => {
  const {
    state,
    actionLoading,
    logout,
    openAuthenticatedExternal,
    refreshState
  } = useTiantiSession()
  const { appConfig, patchAppConfig } = useAppConfig()
  const { controledMihomoConfig, patchControledMihomoConfig } = useControledMihomoConfig()
  const { groups = [], mutate } = useGroups()
  const [traffic, setTraffic] = useState({ up: 0, down: 0 })
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [optimisticTunEnabled, setOptimisticTunEnabled] = useState<boolean | null>(null)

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
  const displayedTunEnabled = optimisticTunEnabled ?? tunEnabled
  const activeMode = (controledMihomoConfig?.mode ?? 'rule') as OutboundMode
  const autoCloseConnection = appConfig?.autoCloseConnection ?? true

  const nodeOptions = useMemo(() => buildTiantiNodeOptions(groups), [groups])

  const usedBytes = asNumber(account.traffic_used_bytes) ?? 0
  const totalBytes = asNumber(account.traffic_total_bytes) ?? 0
  const trafficPercent =
    totalBytes > 0 ? Math.min(100, Math.round((usedBytes / totalBytes) * 100)) : 0
  const expireText = formatAccountExpiry(account)
  const portalUrl = profile?.urls.portal ?? 'https://app.tianti.online/'
  const firstAnnouncement = announcements[0]
  const announcementText = firstAnnouncement
    ? `${firstAnnouncement.title}${firstAnnouncement.content ? `：${firstAnnouncement.content}` : ''}`
    : '暂无公告'

  useEffect(() => {
    if (optimisticTunEnabled !== null && tunEnabled === optimisticTunEnabled) {
      setOptimisticTunEnabled(null)
    }
  }, [optimisticTunEnabled, tunEnabled])

  const handleRefresh = useCallback(async (): Promise<void> => {
    setBusyKey('refresh')
    setMessage(null)

    try {
      await refreshState({ silent: true })
      await Promise.allSettled(nodeOptions.map((node) => mihomoProxyDelay(node.proxy.name)))
      await mutate()
    } catch {
      setMessage('刷新失败，请稍后重试')
    } finally {
      setBusyKey(null)
    }
  }, [mutate, nodeOptions, refreshState])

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
    const nextEnabled = !displayedTunEnabled
    setBusyKey('tun')
    setOptimisticTunEnabled(nextEnabled)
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
              setOptimisticTunEnabled(null)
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
      setOptimisticTunEnabled(null)
      setMessage('虚拟网卡更新失败，请确认权限后重试')
    } finally {
      setBusyKey(null)
    }
  }, [displayedTunEnabled, patchControledMihomoConfig, sysProxyEnabled, tunEnabled])

  const handleModeChange = useCallback(
    async (mode: Extract<OutboundMode, 'rule' | 'global'>): Promise<void> => {
      if (mode === activeMode) return

      setBusyKey(`mode-${mode}`)
      setMessage(null)

      try {
        const globalProxyName = getTiantiGlobalProxyName(nodeOptions)
        await patchControledMihomoConfig({ mode })
        if (mode === 'global' && globalProxyName) {
          await mihomoChangeProxy('GLOBAL', globalProxyName)
        }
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
    [activeMode, autoCloseConnection, mutate, nodeOptions, patchControledMihomoConfig]
  )

  const handleProxyChange = useCallback(
    async (groupNames: string[], proxyName: string): Promise<void> => {
      const key = `proxy-${groupNames.join('|')}-${proxyName}`
      setBusyKey(key)
      setMessage(null)

      try {
        await Promise.all(groupNames.map((groupName) => mihomoChangeProxy(groupName, proxyName)))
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
    `relative flex h-[26px] w-[48px] items-center rounded-full p-[3px] transition-[background-color,opacity] duration-200 ${
      enabled ? 'bg-[#0e2948]' : 'bg-[#d9dde5]'
    }`

  const toggleKnobClass = (enabled: boolean): string =>
    `h-5 w-5 rounded-full bg-white shadow-[0_2px_4px_rgba(19,32,51,0.18)] transition-transform duration-200 ${
      enabled ? 'translate-x-[22px]' : 'translate-x-0'
    }`

  return (
    <div className="h-screen w-full overflow-hidden bg-[#eef2f7] text-[#142033]">
      <div className="grid h-full grid-cols-[250px_minmax(0,1fr)]">
        <aside className="app-drag flex min-h-0 flex-col border-r border-[#cfd6df] bg-[#fafbfe] p-2">
          <div className="mb-3 flex items-center pl-1">
            <h1 className="m-0 text-[23px] font-semibold leading-8 tracking-normal text-[#0e2948]">
              TianTi
            </h1>
          </div>

          <div className="mb-2 grid h-9 grid-cols-2 rounded-[16px] border border-[#e1e5ed] bg-white p-1 shadow-[0_6px_12px_rgba(19,32,51,0.05)]">
            {modeOptions.map((mode) => (
              <button
                key={mode.key}
                className={`app-nodrag rounded-[9px] text-sm transition-[background-color,color,transform,opacity] duration-150 active:scale-[0.98] ${
                  activeMode === mode.key
                    ? 'bg-[#0e2948] font-semibold text-[#ede9dc]'
                    : 'text-[#5d6675]'
                }`}
                disabled={busyKey === `mode-${mode.key}`}
                onClick={() => handleModeChange(mode.key)}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="mb-2 grid grid-cols-2 gap-2">
            <button
              className="app-nodrag min-h-[72px] rounded-[13px] border border-[#e1e5ed] bg-white p-[10px] text-left shadow-[0_6px_12px_rgba(19,32,51,0.05)] transition-[background-color,border-color,transform,opacity] duration-150 active:scale-[0.98]"
              disabled={!appConfig || busyKey === 'connect'}
              onClick={handleConnect}
            >
              <div className="mb-2 flex items-center justify-between text-[#0e2948]">
                <AiOutlineGlobal className="text-[20px]" />
                <span className={toggleClass(sysProxyEnabled)}>
                  <span className={toggleKnobClass(sysProxyEnabled)} />
                </span>
              </div>
              <strong className="text-sm">系统代理</strong>
            </button>

            <button
              className="app-nodrag min-h-[72px] rounded-[13px] border border-[#e1e5ed] bg-white p-[10px] text-left shadow-[0_6px_12px_rgba(19,32,51,0.05)] transition-[background-color,border-color,transform,opacity] duration-150 active:scale-[0.98]"
              disabled={busyKey === 'tun'}
              onClick={handleTunToggle}
            >
              <div className="mb-2 flex items-center justify-between text-[#0e2948]">
                <TbDeviceIpadHorizontalBolt className="text-[20px]" />
                <span className={toggleClass(displayedTunEnabled)}>
                  <span className={toggleKnobClass(displayedTunEnabled)} />
                </span>
              </div>
              <strong className="text-sm">虚拟网卡</strong>
            </button>
          </div>

          <section className="mb-2 rounded-[13px] border border-[#e1e5ed] bg-white p-[10px] shadow-[0_6px_12px_rgba(19,32,51,0.05)]">
            <div className="mb-2 flex items-center justify-between gap-2 text-base font-semibold">
              <span className="block min-w-0 truncate">TianTi</span>
              <button
                className="app-nodrag flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#eef3f8] text-[#0e2948] transition-[background-color,transform,opacity] duration-150 active:scale-[0.96]"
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
            startContent={<AiOutlinePayCircle aria-hidden="true" className="text-[18px]" />}
            onPress={() => profile?.urls.renew && openAuthenticatedExternal(profile.urls.renew)}
          >
            续费套餐
          </Button>
          <Button
            className="app-nodrag mb-2 h-9 rounded-[12px] bg-[#0e2948] font-semibold text-[#ede9dc]"
            isDisabled={!profile?.urls.support}
            startContent={<MdOutlineContactPhone aria-hidden="true" className="text-[18px]" />}
            onPress={() => profile?.urls.support && openAuthenticatedExternal(profile.urls.support)}
          >
            联系客服
          </Button>
          <Button
            className="app-nodrag mb-2 h-9 rounded-[12px] bg-[#0e2948] font-semibold text-[#ede9dc]"
            isLoading={actionLoading}
            startContent={<AiOutlineLogout aria-hidden="true" className="text-[18px]" />}
            onPress={logout}
          >
            退出登录
          </Button>

          <div className="mt-auto px-1 pb-1 text-center text-[12px] leading-5 text-[#8a94a6]">
            <div className="truncate">
              联系邮箱: {profile?.support.email ?? 'ustik261201@gmail.com'}
            </div>
            <div>版本号: {profile?.version.current ?? '1.0.0'}</div>
          </div>
        </aside>

        <main className="app-nodrag min-h-0 bg-[#f5f6fa]">
          <div className="app-drag flex h-11 items-center gap-3 border-b border-[#dce2ea] bg-white px-3 text-base">
            <b className="shrink-0 pl-1 font-semibold">公告</b>
            <div className="tianti-announcement-marquee min-w-0 flex-1 text-sm text-[#ff3855]">
              <span className="tianti-announcement-marquee__content">{announcementText}</span>
            </div>
            <div className="ml-auto shrink-0 text-[#3e4653]">- &nbsp; &times;</div>
          </div>

          <button
            aria-label="打开TianTi官网"
            className="app-nodrag m-2 flex h-14 w-[calc(100%_-_16px)] items-center justify-between rounded-[14px] bg-white px-3 text-left text-[#3e4653] shadow-[0_12px_24px_rgba(19,32,51,0.10)] transition-[transform,opacity] duration-150 active:scale-[0.99]"
            onClick={() => openAuthenticatedExternal(portalUrl)}
          >
            <div className="min-w-0">
              <div className="truncate text-base font-semibold">TianTi官网</div>
              <div className="mt-0.5 truncate text-xs text-[#7d8796]">{portalUrl}</div>
            </div>
            <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-[#eef3f8] text-[#0e2948]">
              <MdOpenInNew />
            </span>
          </button>

          <div className="grid max-h-[calc(100vh-116px)] grid-cols-2 gap-2 overflow-y-auto px-2 pb-3">
            {nodeOptions.length === 0 ? (
              <div className="col-span-2 flex h-44 items-center justify-center rounded-[12px] border border-[#e2e6ee] bg-white text-sm text-[#7d8796]">
                节点同步中，请稍后刷新
              </div>
            ) : (
              nodeOptions.map((node) => {
                const key = `proxy-${node.groupNames.join('|')}-${node.proxy.name}`
                const selected = node.selected
                const status = formatTiantiNodeStatus(node.proxy)
                const connected = status === '正常'

                return (
                  <button
                    key={key}
                    className={`app-nodrag flex h-10 min-w-0 items-center justify-between gap-2 rounded-[9px] border px-3 text-left text-base shadow-[0_4px_8px_rgba(19,32,51,0.04)] transition-[background-color,border-color,transform,opacity] duration-150 active:scale-[0.98] ${
                      selected
                        ? 'border-[#0e2948] bg-[#dfe9f5]'
                        : 'border-[#e2e6ee] bg-white hover:border-[#b9c5d2]'
                    }`}
                    aria-busy={busyKey === key}
                    disabled={busyKey === key}
                    onClick={() => handleProxyChange(node.groupNames, node.proxy.name)}
                  >
                    <span className="min-w-0 truncate">{node.proxy.name}</span>
                    <span
                      className={`min-w-[42px] text-right shrink-0 text-sm ${connected ? 'text-[#18c76a]' : 'text-[#ff3855]'}`}
                    >
                      {status}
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
