import React, { ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import {
  TiantiClientState,
  tiantiGetState,
  tiantiLogin,
  tiantiLogout,
  tiantiRegister,
  tiantiResetPassword,
  tiantiSendEmailCode,
  tiantiOpenAuthenticatedExternal,
  tiantiOpenExternal
} from '@renderer/utils/ipc'

interface TiantiSessionContextValue {
  state: TiantiClientState | null
  loading: boolean
  actionLoading: boolean
  error: string | null
  login: (email: string, password: string) => Promise<void>
  register: (
    email: string,
    password: string,
    emailCode: string,
    inviteCode?: string
  ) => Promise<void>
  sendEmailCode: (email: string) => Promise<boolean>
  resetPassword: (email: string, password: string, emailCode: string) => Promise<boolean>
  logout: () => Promise<void>
  openExternal: (url: string) => Promise<void>
  openAuthenticatedExternal: (url: string) => Promise<void>
  refreshState: (options?: { silent?: boolean }) => Promise<void>
  clearError: () => void
}

const TiantiSessionContext = React.createContext<TiantiSessionContextValue | undefined>(undefined)

function getActionErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error.trim()) {
    return error.trim()
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim()
  }
  return fallback
}

export const TiantiSessionProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, setState] = useState<TiantiClientState | null>(null)
  const stateRef = React.useRef<TiantiClientState | null>(null)
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const setSessionState = useCallback((nextState: TiantiClientState | null) => {
    stateRef.current = nextState
    setState(nextState)
  }, [])

  const refreshState = useCallback(async (options?: { silent?: boolean }) => {
    const shouldShowLoading = !options?.silent && !stateRef.current
    if (shouldShowLoading) {
      setLoading(true)
    }
    try {
      setSessionState(await tiantiGetState())
      setError(null)
    } catch {
      setError('无法连接 TianTi 服务，请稍后重试')
    } finally {
      if (shouldShowLoading) {
        setLoading(false)
      }
    }
  }, [setSessionState])

  const login = useCallback(async (email: string, password: string) => {
    setActionLoading(true)
    try {
      setSessionState(await tiantiLogin(email, password))
      setError(null)
    } catch (error) {
      setError(getActionErrorMessage(error, '登录失败，请检查账号密码或稍后重试'))
    } finally {
      setActionLoading(false)
    }
  }, [setSessionState])

  const register = useCallback(
    async (email: string, password: string, emailCode: string, inviteCode?: string) => {
      setActionLoading(true)
      try {
        setSessionState(await tiantiRegister(email, password, emailCode, inviteCode))
        setError(null)
      } catch (error) {
        setError(getActionErrorMessage(error, '注册失败，请检查验证码或稍后重试'))
      } finally {
        setActionLoading(false)
      }
    },
    [setSessionState]
  )

  const sendEmailCode = useCallback(async (email: string): Promise<boolean> => {
    setActionLoading(true)
    try {
      await tiantiSendEmailCode(email)
      setError(null)
      return true
    } catch (error) {
      setError(getActionErrorMessage(error, '验证码发送失败，请稍后重试'))
      return false
    } finally {
      setActionLoading(false)
    }
  }, [])

  const resetPassword = useCallback(async (email: string, password: string, emailCode: string): Promise<boolean> => {
    setActionLoading(true)
    try {
      await tiantiResetPassword(email, password, emailCode)
      setError(null)
      return true
    } catch (error) {
      setError(getActionErrorMessage(error, '重置密码失败，请检查验证码或稍后重试'))
      return false
    } finally {
      setActionLoading(false)
    }
  }, [])

  const logout = useCallback(async () => {
    setActionLoading(true)
    try {
      await tiantiLogout()
      setSessionState(await tiantiGetState())
      setError(null)
    } catch {
      setError('退出登录失败，请稍后重试')
    } finally {
      setActionLoading(false)
    }
  }, [setSessionState])

  const openExternal = useCallback(async (url: string) => {
    await tiantiOpenExternal(url)
  }, [])

  const openAuthenticatedExternal = useCallback(async (url: string) => {
    await tiantiOpenAuthenticatedExternal(url)
  }, [])

  useEffect(() => {
    refreshState()
  }, [refreshState])

  const value = useMemo(
    () => ({
      state,
      loading,
      actionLoading,
      error,
      login,
      register,
      sendEmailCode,
      resetPassword,
      logout,
      openExternal,
      openAuthenticatedExternal,
      refreshState,
      clearError: () => setError(null)
    }),
    [
      actionLoading,
      error,
      loading,
      login,
      register,
      logout,
      openAuthenticatedExternal,
      openExternal,
      resetPassword,
      sendEmailCode,
      refreshState,
      state
    ]
  )

  return <TiantiSessionContext.Provider value={value}>{children}</TiantiSessionContext.Provider>
}

export function useTiantiSession(): TiantiSessionContextValue {
  const context = React.useContext(TiantiSessionContext)
  if (!context) {
    throw new Error('useTiantiSession must be used within TiantiSessionProvider')
  }
  return context
}
