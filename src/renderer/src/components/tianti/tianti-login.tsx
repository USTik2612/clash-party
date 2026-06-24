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
    <div className="min-h-screen w-full bg-[#eef2f7] text-[#142033]">
      <div className="grid min-h-screen grid-cols-1 overflow-hidden bg-white lg:grid-cols-[31%_69%]">
        <section className="app-drag relative flex min-h-[300px] flex-col items-center overflow-hidden bg-[#0e2948] px-5 py-9 text-[#ede9dc] lg:min-h-screen">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_22%_76%,rgba(237,235,224,0.18),transparent_16%),radial-gradient(circle_at_74%_24%,rgba(255,255,255,0.12),transparent_13%)]" />
          <div className="relative z-[1] mt-2 flex flex-col items-center">
            <img src={logo} className="h-24 w-24 object-contain" />
            <div className="mt-4 text-[27px] font-semibold leading-8">TianTi</div>
            <div className="mt-2 text-center text-[18px] leading-[1.25]">
              <div className="whitespace-nowrap">跨境网络</div>
              <div className="whitespace-nowrap">快速稳定</div>
            </div>
          </div>
          <div className="relative z-[1] mt-auto w-full pt-10 text-center text-xs leading-6 text-[#cbd6e3]">
            <div>联系邮箱: {profile?.support.email ?? 'ustik261201@gmail.com'}</div>
            <div>版本号: {profile?.version.current ?? '1.0.0'}</div>
          </div>
        </section>

        <main className="app-nodrag flex items-center justify-center px-6 py-10">
          <form className="w-full max-w-[420px]" onSubmit={handleSubmit}>
            <div className="mb-7">
              <div className="text-[24px] font-semibold">登录</div>
              <div className="mt-2 text-sm text-[#7d8796]">使用 TianTi 官网账号进入客户端。</div>
            </div>

            <div className="flex flex-col gap-[18px]">
              <Input
                type="email"
                label="邮箱:"
                value={email}
                onValueChange={(value) => {
                  setEmail(value)
                  clearError()
                }}
                autoComplete="email"
                classNames={{
                  label: 'text-base text-[#142033]',
                  inputWrapper:
                    'h-[42px] rounded-[6px] border border-[#cfd7e3] bg-white shadow-none'
                }}
              />
              <Input
                type="password"
                label="密码:"
                value={password}
                onValueChange={(value) => {
                  setPassword(value)
                  clearError()
                }}
                autoComplete="current-password"
                classNames={{
                  label: 'text-base text-[#142033]',
                  inputWrapper:
                    'h-[42px] rounded-[6px] border border-[#cfd7e3] bg-white shadow-none'
                }}
              />
              {error && <div className="text-sm text-danger">{error}</div>}
              <Button
                className="mt-1 h-[42px] rounded-[6px] bg-[#0e2948] font-semibold text-[#ede9dc]"
                type="submit"
                isDisabled={!canSubmit}
                isLoading={actionLoading}
              >
                登录
              </Button>
            </div>

            <div className="mt-4 flex items-center justify-between text-base text-[#142033]">
              <Button
                className="h-auto min-w-0 bg-transparent px-0 text-base text-[#142033]"
                variant="light"
                onPress={() => profile?.urls.register && openExternal(profile.urls.register)}
              >
                注册
              </Button>
              <Button
                className="h-auto min-w-0 bg-transparent px-0 text-base text-[#142033]"
                variant="light"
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
