import { Button, Divider, Progress } from '@heroui/react'
import logo from '@renderer/assets/tianti-logo.svg'
import { useTiantiSession } from '@renderer/hooks/use-tianti-session'

function asNumber(value: unknown): number {
  const number = Number(value ?? 0)
  return Number.isFinite(number) ? number : 0
}

function asText(value: unknown, fallback = '-'): string {
  return typeof value === 'string' && value.trim() ? value : fallback
}

function formatBytes(value: number): string {
  if (value <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1)
  return `${(value / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}

function formatAccountExpiry(account: { expired_at?: unknown; status?: unknown }): string {
  if (
    account.status === 'no_active_plan' ||
    account.status === 'plan_expired' ||
    account.status === 'traffic_exhausted'
  ) {
    return '订阅过期请续费'
  }
  return asText(account.expired_at)
}

const TiantiAccountPanel: React.FC<{ iconOnly?: boolean }> = ({ iconOnly = false }) => {
  const { state, actionLoading, logout, openExternal } = useTiantiSession()
  if (!state?.signedIn || !state.session) return null

  const { profile, session } = state
  const account = session.account
  const used = asNumber(account.traffic_used_bytes)
  const total = asNumber(account.traffic_total_bytes)
  const remaining = asNumber(account.traffic_remaining_bytes)
  const progress = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0

  if (iconOnly) {
    return (
      <div className="flex justify-center">
        <img src={logo} className="h-9 w-9 rounded-[9px]" />
      </div>
    )
  }

  return (
    <section className="app-nodrag mx-2 mb-2 rounded-[14px] border border-[#d8e0ea] bg-white/80 p-3 text-[#0e2948] shadow-sm dark:border-[#21354d] dark:bg-[#101d2b] dark:text-[#edf0f5]">
      <div className="flex items-center gap-2">
        <img src={logo} className="h-10 w-10 rounded-[10px]" />
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">TianTi</div>
          <div className="truncate text-xs text-[#66758a] dark:text-[#aab6c4]">
            {asText(account.email)}
          </div>
        </div>
      </div>

      <Divider className="my-3" />

      <div className="space-y-2 text-xs">
        <div className="flex justify-between gap-3">
          <span className="text-[#66758a] dark:text-[#aab6c4]">套餐</span>
          <span className="truncate font-medium">{asText(account.plan_name)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-[#66758a] dark:text-[#aab6c4]">到期</span>
          <span className="truncate font-medium">{formatAccountExpiry(account)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-[#66758a] dark:text-[#aab6c4]">剩余</span>
          <span className="font-medium">{formatBytes(remaining)}</span>
        </div>
        {total > 0 && (
          <Progress
            aria-label="TianTi traffic usage"
            size="sm"
            value={progress}
            className="pt-1"
          />
        )}
      </div>

      {session.announcements.length > 0 && (
        <div className="mt-3 rounded-[10px] bg-[#eef4fa] p-2 text-xs dark:bg-[#17263a]">
          <div className="mb-1 font-medium">公告</div>
          <div className="line-clamp-2 text-[#516174] dark:text-[#b9c5d2]">
            {session.announcements[0].title}
            {session.announcements[0].content ? `：${session.announcements[0].content}` : ''}
          </div>
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button size="sm" color="primary" onPress={() => openExternal(profile.urls.renew)}>
          续费
        </Button>
        <Button size="sm" variant="flat" isLoading={actionLoading} onPress={logout}>
          退出
        </Button>
      </div>

      <div className="mt-3 text-[11px] leading-5 text-[#66758a] dark:text-[#aab6c4]">
        <div className="truncate">{profile.support.email}</div>
        <div>Version {profile.version.current}</div>
      </div>
    </section>
  )
}

export default TiantiAccountPanel
