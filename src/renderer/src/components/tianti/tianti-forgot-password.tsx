import { FormEvent, useEffect, useMemo, useState } from 'react'
import { Button, Input } from '@heroui/react'
import { IoMdEye, IoMdEyeOff } from 'react-icons/io'
import { useNavigate } from 'react-router-dom'
import { useTiantiSession } from '@renderer/hooks/use-tianti-session'
import TianTiAuthBrandPanel from './tianti-auth-brand-panel'

const inputClassNames = {
  inputWrapper:
    'h-[42px] rounded-[6px] border border-[#cfd7e3] bg-white shadow-none data-[hover=true]:bg-white data-[slot=input-wrapper]:!bg-white group-data-[focus=true]:border-[#0e2948]',
  input:
    'text-[#142033] caret-[#0e2948] data-[slot=input]:!text-[#142033] data-[slot=input]:placeholder:!text-[#7b8493]'
}

const TiantiForgotPassword: React.FC = () => {
  const { state, actionLoading, error, resetPassword, sendEmailCode, clearError } = useTiantiSession()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [confirmVisible, setConfirmVisible] = useState(false)
  const [emailCodeCooldown, setEmailCodeCooldown] = useState(0)
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string | null>(null)
  const passwordMismatchMessage =
    password !== '' && confirmPassword !== '' && password !== confirmPassword
      ? '两次输入的密码不一致'
      : null

  useEffect(() => {
    if (emailCodeCooldown <= 0) {
      return
    }

    const timer = window.setTimeout(() => {
      setEmailCodeCooldown((seconds) => Math.max(seconds - 1, 0))
    }, 1000)

    return () => window.clearTimeout(timer)
  }, [emailCodeCooldown])

  const clearFormFeedback = (): void => {
    clearError()
    setResetSuccessMessage(null)
  }

  const canSubmit = useMemo(
    () =>
      email.trim() !== '' &&
      password.trim() !== '' &&
      confirmPassword.trim() !== '' &&
      emailCode.trim() !== '' &&
      !passwordMismatchMessage,
    [confirmPassword, email, emailCode, password]
  )

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (!canSubmit) return
    setResetSuccessMessage(null)
    if (await resetPassword(email.trim(), password, emailCode.trim())) {
      setResetSuccessMessage('密码重置成功，请返回登录')
    }
  }

  const handleSendEmailCode = async (): Promise<void> => {
    const trimmedEmail = email.trim()
    if (!trimmedEmail || actionLoading || emailCodeCooldown > 0) return
    if (await sendEmailCode(trimmedEmail)) {
      setEmailCodeCooldown(60)
    }
  }

  return (
    <div className="grid h-screen w-full grid-cols-[31%_69%] overflow-hidden bg-white text-[#142033]">
      <TianTiAuthBrandPanel profile={state?.profile} />

      <main className="app-nodrag flex min-w-0 flex-col bg-white">
        <div className="app-drag relative flex h-12 shrink-0 items-center justify-center border-b border-[#d8dde6] bg-white text-[17px] font-normal">
          <Button
            className="app-nodrag absolute left-[18px] h-auto min-w-0 bg-transparent px-0 text-base font-normal text-[#142033]"
            variant="light"
            onPress={() => navigate('/login')}
          >
            返回登录
          </Button>
          <span>忘记密码</span>
          <div className="absolute right-[18px] flex items-center gap-[22px] text-[#202938]">
            <span aria-hidden="true">-</span>
            <span aria-hidden="true">×</span>
          </div>
        </div>

        <div className="flex h-[calc(100%_-_48px)] items-center justify-center px-[9%]">
          <form className="w-full max-w-[430px]" onSubmit={handleSubmit}>
            <div className="mb-[16px]">
              <label className="mb-[7px] block text-base" htmlFor="tianti-forgot-email">
                邮箱:
              </label>
              <Input id="tianti-forgot-email" type="email" value={email} onValueChange={(value) => { setEmail(value); clearFormFeedback() }} classNames={inputClassNames} />
            </div>
            <div className="mb-[16px]">
              <label className="mb-[7px] block text-base" htmlFor="tianti-forgot-password">
                新密码:
              </label>
              <Input
                id="tianti-forgot-password"
                type={passwordVisible ? 'text' : 'password'}
                value={password}
                onValueChange={(value) => { setPassword(value); clearFormFeedback() }}
                endContent={<button type="button" className="app-nodrag flex h-7 w-7 items-center justify-center rounded-full text-[#5d6675] hover:bg-[#eef3f8] hover:text-[#0e2948]" onClick={() => setPasswordVisible((visible) => !visible)} onMouseDown={(event) => event.preventDefault()} aria-label={passwordVisible ? '隐藏密码' : '显示密码'}>{passwordVisible ? <IoMdEyeOff className="text-[18px]" /> : <IoMdEye className="text-[18px]" />}</button>}
                classNames={inputClassNames}
              />
            </div>
            <div className="mb-[16px]">
              <label className="mb-[7px] block text-base" htmlFor="tianti-forgot-confirm">
                确认新密码:
              </label>
              <Input
                id="tianti-forgot-confirm"
                type={confirmVisible ? 'text' : 'password'}
                value={confirmPassword}
                onValueChange={(value) => { setConfirmPassword(value); clearFormFeedback() }}
                endContent={<button type="button" className="app-nodrag flex h-7 w-7 items-center justify-center rounded-full text-[#5d6675] hover:bg-[#eef3f8] hover:text-[#0e2948]" onClick={() => setConfirmVisible((visible) => !visible)} onMouseDown={(event) => event.preventDefault()} aria-label={confirmVisible ? '隐藏密码' : '显示密码'}>{confirmVisible ? <IoMdEyeOff className="text-[18px]" /> : <IoMdEye className="text-[18px]" />}</button>}
                classNames={inputClassNames}
              />
            </div>
            {passwordMismatchMessage && (
              <div className="-mt-[8px] mb-[16px] text-sm text-danger">{passwordMismatchMessage}</div>
            )}
            <div className="mb-[16px]">
              <label className="mb-[7px] block text-base" htmlFor="tianti-forgot-code">
                邮箱验证码:
              </label>
              <div className="flex gap-2">
                <Input id="tianti-forgot-code" value={emailCode} onValueChange={(value) => { setEmailCode(value); clearFormFeedback() }} classNames={inputClassNames} />
                <Button
                  type="button"
                  className={`h-[42px] min-w-[104px] rounded-[6px] ${
                    !email.trim() || actionLoading || emailCodeCooldown > 0
                      ? 'bg-[#e3e7ee] text-[#8b94a3] opacity-100'
                      : 'bg-[#eef3f8] text-[#0e2948]'
                  }`}
                  onPress={handleSendEmailCode}
                  isDisabled={!email.trim() || actionLoading || emailCodeCooldown > 0}
                >
                  {emailCodeCooldown > 0 ? `${emailCodeCooldown}s` : '发送验证码'}
                </Button>
              </div>
            </div>
            {error && <div className="mb-[18px] text-sm text-danger">{error}</div>}
            {resetSuccessMessage && <div className="mb-[18px] text-sm text-[#16803c]">{resetSuccessMessage}</div>}
            <Button type="submit" className="mt-1 h-[42px] w-full rounded-[6px] bg-[#0e2948] font-semibold text-[#ede9dc]" isDisabled={!canSubmit} isLoading={actionLoading}>重置密码</Button>
          </form>
        </div>
      </main>
    </div>
  )
}

export default TiantiForgotPassword
