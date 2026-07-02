import { ReactNode } from 'react'
import { Spinner } from '@heroui/react'
import logo from '@renderer/assets/tianti-logo.svg'
import { useTiantiSession } from '@renderer/hooks/use-tianti-session'
import TiantiAuthRoutes from '@renderer/routes/tianti-auth-routes'

const TiantiAuthGate: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { state, loading } = useTiantiSession()

  if (loading || !state) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#f4f7fb] dark:bg-[#0b1420]">
        <div className="flex items-center gap-3 text-[#0e2948] dark:text-[#edf0f5]">
          <img src={logo} className="h-10 w-10 rounded-[10px]" />
          <Spinner size="sm" />
        </div>
      </div>
    )
  }

  if (!state.signedIn) {
    return <TiantiAuthRoutes />
  }

  return <>{children}</>
}

export default TiantiAuthGate
