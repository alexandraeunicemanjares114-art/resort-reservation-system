import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, getDashboardPathForRole, useAuth } from '@/features/authentication/AuthContext'
import { ProtectedRoute } from '@/routes/ProtectedRoute'
import { Skeleton } from '@/components/ui/skeleton'

const LoginPage = lazy(() => import('@/pages/LoginPage'))
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'))
const CustomerPortal = lazy(() => import('@/pages/customer/CustomerPortal'))
const StaffPortal = lazy(() => import('@/pages/staff/StaffPortal'))
const OwnerPortal = lazy(() => import('@/pages/owner/OwnerPortal'))

function PageFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="liquid-glass w-full max-w-md space-y-4 p-8">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  )
}

function RootRedirect() {
  const { user, role, loading } = useAuth()
  if (loading) return <PageFallback />
  if (!user) return <Navigate to="/login" replace />
  return <Navigate to={getDashboardPathForRole(role)} replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            <Route element={<ProtectedRoute allowedRoles={['customer']} />}>
              <Route path="/customer/*" element={<CustomerPortal />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['staff']} />}>
              <Route path="/staff/*" element={<StaffPortal />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['owner']} />}>
              <Route path="/owner/*" element={<OwnerPortal />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}
