import { Navigate, Route, Routes } from 'react-router-dom'
import TiantiLogin from '@renderer/components/tianti/tianti-login'
import TiantiRegister from '@renderer/components/tianti/tianti-register'
import TiantiForgotPassword from '@renderer/components/tianti/tianti-forgot-password'

const TiantiAuthRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/login" element={<TiantiLogin />} />
      <Route path="/register" element={<TiantiRegister />} />
      <Route path="/forgetpassword" element={<TiantiForgotPassword />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}

export default TiantiAuthRoutes
