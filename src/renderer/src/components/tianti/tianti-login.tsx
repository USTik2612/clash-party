import { FormEvent, useEffect, useMemo, useState } from 'react'
import { Button, Input } from '@heroui/react'
import { useTiantiSession } from '@renderer/hooks/use-tianti-session'
import {
  tiantiClearRememberedCredentials as clearRememberedCredentials,
  tiantiLoadRememberedCredentials as loadRememberedCredentials,
  tiantiSaveRememberedCredentials as saveRememberedCredentials
} from '@renderer/utils/ipc'
import { IoMdEye, IoMdEyeOff } from 'react-icons/io'
import { useNavigate } from 'react-router-dom'
import TianTiAuthBrandPanel from './tianti-auth-brand-panel'

const TiantiLogin: React.FC = () => {
  const { state, actionLoading, error, login, clearError } = useTiantiSession()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [rememberPassword, setRememberPassword] = useState(false)
  const profile = state?.profile
  const canSubmit = useMemo(() => email.trim() !== '' && password.trim() !== '', [email, password])

  useEffect(() => {
    let cancelled = false
    void loadRememberedCredentials()
      .then((credentials) => {
        if (cancelled || !credentials) return
        setEmail(credentials.email)
        setPassword(credentials.password)
        setRememberPassword(true)
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [])

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (!canSubmit) return
    await login(email.trim(), password)
    if (rememberPassword) {
      await saveRememberedCredentials({ email: email.trim(), password })
    } else {
      await clearRememberedCredentials()
    }
  }

  const inputClassNames = {
    inputWrapper:
      'h-[42px] rounded-[6px] border border-[#cfd7e3] bg-white shadow-none data-[hover=true]:bg-white data-[slot=input-wrapper]:!bg-white group-data-[focus=true]:border-[#0e2948]',
    input:
      'text-[#142033] caret-[#0e2948] data-[slot=input]:!text-[#142033] data-[slot=input]:placeholder:!text-[#7b8493]'
  }

  return (
    <div className="grid h-screen w-full grid-cols-[31%_69%] overflow-hidden bg-white text-[#142033]">
      <TianTiAuthBrandPanel profile={profile} />

      <main className="app-nodrag flex min-w-0 flex-col bg-white">
        <div className="app-drag relative flex h-12 shrink-0 items-center justify-center border-b border-[#d8dde6] bg-white text-[17px] font-normal">
          <span>登录</span>
          <div className="absolute right-[18px] flex items-center gap-[22px] text-[#202938]">
            <span aria-hidden="true">-</span>
            <span aria-hidden="true">×</span>
          </div>
        </div>

        <div className="flex h-[calc(100%_-_48px)] items-center justify-center px-[9%]">
          <form className="w-full max-w-[430px]" onSubmit={handleSubmit}>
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
                classNames={inputClassNames}
              />
            </div>

            <div className="mb-[18px]">
              <label className="mb-[7px] block text-base" htmlFor="tianti-login-password">
                密码:
              </label>
              <Input
                id="tianti-login-password"
                type={passwordVisible ? 'text' : 'password'}
                aria-label="密码"
                value={password}
                onValueChange={(value) => {
                  setPassword(value)
                  clearError()
                }}
                autoComplete="current-password"
                endContent={
                  <button
                    type="button"
                    className="app-nodrag flex h-7 w-7 items-center justify-center rounded-full text-[#5d6675] hover:bg-[#eef3f8] hover:text-[#0e2948]"
                    aria-label={passwordVisible ? '隐藏密码' : '显示密码'}
                    onClick={() => setPasswordVisible((visible) => !visible)}
                    onMouseDown={(event) => event.preventDefault()}
                  >
                    {passwordVisible ? <IoMdEyeOff className="text-[18px]" /> : <IoMdEye className="text-[18px]" />}
                  </button>
                }
                classNames={inputClassNames}
              />
            </div>

            {error && <div className="mb-[14px] text-sm text-danger">{error}</div>}

            <div className="remember-row mb-[18px] flex items-center justify-between text-sm text-[#142033]">
              <label
                className="app-nodrag group inline-flex cursor-pointer select-none items-center gap-[8px]"
                htmlFor="tianti-login-remember"
              >
                <input
                  id="tianti-login-remember"
                  type="checkbox"
                  checked={rememberPassword}
                  onChange={(event) => setRememberPassword(event.currentTarget.checked)}
                  className="peer sr-only"
                />
                <span
                  id="tianti-login-remember-control"
                  aria-hidden="true"
                  className="flex h-[17px] w-[17px] items-center justify-center rounded-[4px] border border-[#b7c2d0] bg-white transition-colors peer-checked:border-[#0e2948] peer-checked:bg-[#0e2948] group-hover:border-[#0e2948]"
                >
                  <span className="h-[8px] w-[4px] rotate-45 border-b-[2px] border-r-[2px] border-white" />
                </span>
                <span className="leading-none">记住密码</span>
              </label>
              <Button
                className="h-auto min-w-0 bg-transparent px-0 text-sm text-[#0e2948]"
                variant="light"
                onPress={() => navigate('/forgetpassword')}
              >
                忘记密码
              </Button>
            </div>

            <Button
              className="mt-1 h-[42px] w-full rounded-[6px] bg-[#0e2948] font-semibold text-[#ede9dc]"
              type="submit"
              isDisabled={!canSubmit}
              isLoading={actionLoading}
            >
              登录
            </Button>

            <div className="mt-[14px] flex items-center justify-center text-base text-[#142033]">
              <Button
                className="h-auto min-w-0 bg-transparent px-0 text-base text-[#142033]"
                variant="light"
                onPress={() => navigate('/register')}
              >
                注册
              </Button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}

export default TiantiLogin
