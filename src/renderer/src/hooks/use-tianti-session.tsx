import React, { ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import {
  TiantiClientState,
  tiantiGetState,
  tiantiLogin,
  tiantiLogout,
  tiantiOpenExternal
} from '@renderer/utils/ipc'

interface TiantiSessionContextValue {
  state: TiantiClientState | null
  loading: boolean
  actionLoading: boolean
  error: string | null
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  openExternal: (url: string) => Promise<void>
  refreshState: () => Promise<void>
  clearError: () => void
}

const TiantiSessionContext = React.createContext<TiantiSessionContextValue | undefined>(undefined)

export const TiantiSessionProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, setState] = useState<TiantiClientState | null>(null)
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refreshState = useCallback(async () => {
    setLoading(true)
    try {
      setState(await tiantiGetState())
      setError(null)
    } catch {
      setError('无法连接 TianTi 服务，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    setActionLoading(true)
    try {
      setState(await tiantiLogin(email, password))
      setError(null)
    } catch {
      setError('登录失败，请检查账号密码或稍后重试')
    } finally {
      setActionLoading(false)
    }
  }, [])

  const logout = useCallback(async () => {
    setActionLoading(true)
    try {
      await tiantiLogout()
      setState(await tiantiGetState())
      setError(null)
    } catch {
      setError('退出登录失败，请稍后重试')
    } finally {
      setActionLoading(false)
    }
  }, [])

  const openExternal = useCallback(async (url: string) => {
    await tiantiOpenExternal(url)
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
      logout,
      openExternal,
      refreshState,
      clearError: () => setError(null)
    }),
    [actionLoading, error, loading, login, logout, openExternal, refreshState, state]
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
