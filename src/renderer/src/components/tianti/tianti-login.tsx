import { FormEvent, useMemo, useState } from 'react'
import { Button, Input } from '@heroui/react'
import logo from '@renderer/assets/tianti-logo.svg'
import { useTiantiSession } from '@renderer/hooks/use-tianti-session'

const TiantiLogin: React.FC = () => {
  const { state, actionLoading, error, login, openExternal, clearError } = useTiantiSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const profile = state?.profile
  const canSubmit = useMemo(() => email.trim() !== '' && password.trim() !== '', [email, password])

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (!canSubmit) return
    await login(email.trim(), password)
  }

  return (
    <div className="min-h-screen w-full bg-[#f4f7fb] text-[#0e2948] dark:bg-[#0b1420] dark:text-[#edf0f5]">
      <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[0.95fr_1.05fr]">
        <section className="flex min-h-[280px] flex-col justify-between bg-[#0e2948] p-8 text-[#ede9dc] lg:min-h-screen lg:p-10">
          <div className="app-drag flex items-center gap-3">
            <img src={logo} className="h-11 w-11 rounded-[10px]" />
            <div>
              <div className="text-xl font-semibold leading-6">TianTi</div>
              <div className="text-sm text-[#c9d3df]">跨境网络，快速稳定</div>
            </div>
          </div>
          <div className="max-w-[520px] py-12 lg:py-0">
            <h1 className="text-[34px] font-semibold leading-tight lg:text-[42px]">
              登录后自动同步你的套餐和节点
            </h1>
            <p className="mt-4 max-w-[30rem] text-sm leading-7 text-[#c9d3df]">
              使用在 TianTi 官网注册的邮箱和密码。无需复制订阅链接，登录后即可进入客户端。
            </p>
          </div>
          <div className="text-xs leading-6 text-[#b7c4d0]">
            <div>{profile?.support.email ?? 'ustik261201@gmail.com'}</div>
            <div>Version {profile?.version.current ?? '1.0.0'}</div>
          </div>
        </section>

        <main className="flex items-center justify-center px-6 py-10">
          <form
            className="app-nodrag w-full max-w-[420px] rounded-[18px] border border-[#d7dee8] bg-white p-6 shadow-[0_18px_60px_rgba(14,41,72,0.10)] dark:border-[#20334a] dark:bg-[#101d2b]"
            onSubmit={handleSubmit}
          >
            <div className="mb-6">
              <div className="text-2xl font-semibold">账号登录</div>
              <div className="mt-2 text-sm text-[#66758a] dark:text-[#aab6c4]">
                请输入官网账号，客户端会自动完成配置。
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <Input
                type="email"
                label="邮箱"
                value={email}
                onValueChange={(value) => {
                  setEmail(value)
                  clearError()
                }}
                autoComplete="email"
              />
              <Input
                type="password"
                label="密码"
                value={password}
                onValueChange={(value) => {
                  setPassword(value)
                  clearError()
                }}
                autoComplete="current-password"
              />
              {error && <div className="text-sm text-danger">{error}</div>}
              <Button color="primary" type="submit" isDisabled={!canSubmit} isLoading={actionLoading}>
                登录并同步
              </Button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button
                variant="flat"
                onPress={() => profile?.urls.register && openExternal(profile.urls.register)}
              >
                注册账号
              </Button>
              <Button
                variant="flat"
                onPress={() =>
                  profile?.urls.forgot_password && openExternal(profile.urls.forgot_password)
                }
              >
                忘记密码
              </Button>
            </div>
          </form>
        </main>
      </div>
    </div>
  )
}

export default TiantiLogin
