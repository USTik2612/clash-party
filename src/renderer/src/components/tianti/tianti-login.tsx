import { FormEvent, useMemo, useState } from 'react'
import { Button, Input } from '@heroui/react'
import logoMark from '@renderer/assets/tianti-logo-mark.svg'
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
    <div className="h-screen w-full overflow-hidden bg-white text-[#142033]">
      <div className="app-drag relative flex h-12 items-center justify-center border-b border-[#d8dde6] bg-white text-[17px] font-normal">
        <span>登录</span>
        <div className="absolute right-[18px] flex items-center gap-[22px] text-[#202938]">
          <span aria-hidden="true">-</span>
          <span aria-hidden="true">×</span>
        </div>
      </div>

      <div className="grid h-[calc(100%_-_48px)] grid-cols-[31%_69%] bg-white">
        <section className="app-drag relative flex min-w-0 flex-col items-center overflow-hidden bg-[#0e2948] px-[18px] pb-[18px] pt-[34px] text-[#ede9dc]">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_22%_76%,rgba(237,235,224,0.18),transparent_16%),radial-gradient(circle_at_74%_24%,rgba(255,255,255,0.12),transparent_13%),linear-gradient(135deg,transparent_0_56%,rgba(237,235,224,0.07)_56%_57%,transparent_57%)]" />
          <div className="pointer-events-none absolute bottom-[78px] left-[-18%] right-[-18%] h-[170px] opacity-35 bg-[linear-gradient(34deg,transparent_44%,rgba(237,235,224,0.46)_45%,transparent_46%),linear-gradient(154deg,transparent_40%,rgba(237,235,224,0.4)_41%,transparent_42%)]" />

          <div className="relative z-[1] flex flex-col items-center">
            <img src={logoMark} alt="TianTi" className="h-24 w-24 object-contain" />
            <div className="mt-[14px] text-[27px] font-semibold leading-8">TianTi</div>
            <div className="mt-2 max-w-[132px] text-center text-[18px] leading-[1.22]">
              <span className="block whitespace-nowrap">跨境网络</span>
              <span className="block whitespace-nowrap">快速稳定</span>
            </div>
          </div>

          <div className="relative z-[1] mt-auto w-full pt-4 text-center text-xs leading-[1.9] text-[#cbd6e3]">
            <div className="truncate">联系邮箱: {profile?.support.email ?? 'ustik261201@gmail.com'}</div>
            <div>版本号: {profile?.version.current ?? '1.0.0'}</div>
          </div>
        </section>

        <main className="app-nodrag min-w-0 bg-white">
          <form className="w-full px-[9%] pt-[50px]" onSubmit={handleSubmit}>
            <div className="mb-[18px]">
              <label className="mb-[7px] block text-base" htmlFor="tianti-login-email">
                邮箱:
              </label>
              <Input
                id="tianti-login-email"
                type="email"
                aria-label="邮箱"
                value={email}
                onValueChange={(value) => {
                  setEmail(value)
                  clearError()
                }}
                autoComplete="email"
                classNames={{
                  inputWrapper:
                    'h-[42px] rounded-[6px] border border-[#cfd7e3] bg-white shadow-none data-[hover=true]:bg-white group-data-[focus=true]:border-[#0e2948]',
                  input: 'text-[#142033]'
                }}
              />
            </div>

            <div className="mb-[18px]">
              <label className="mb-[7px] block text-base" htmlFor="tianti-login-password">
                密码:
              </label>
              <Input
                id="tianti-login-password"
                type="password"
                aria-label="密码"
                value={password}
                onValueChange={(value) => {
                  setPassword(value)
                  clearError()
                }}
                autoComplete="current-password"
                classNames={{
                  inputWrapper:
                    'h-[42px] rounded-[6px] border border-[#cfd7e3] bg-white shadow-none data-[hover=true]:bg-white group-data-[focus=true]:border-[#0e2948]',
                  input: 'text-[#142033]'
                }}
              />
            </div>

            {error && <div className="mb-[18px] text-sm text-danger">{error}</div>}

            <Button
              className="mt-1 h-[42px] w-full rounded-[6px] bg-[#0e2948] font-semibold text-[#ede9dc]"
              type="submit"
              isDisabled={!canSubmit}
              isLoading={actionLoading}
            >
              登录
            </Button>

            <div className="mt-[14px] flex items-center justify-between text-base text-[#142033]">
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
