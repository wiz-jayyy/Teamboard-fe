import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import { AppLayout } from '@/components/layout/AppLayout'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ApiError } from '@/lib/api'
import { AuthProvider } from '@/lib/auth'
import { BoardPage } from '@/pages/BoardPage'
import { InvitePage, ProfilePage } from '@/pages/MiscPages'
import { NotFound } from '@/pages/NotFoundPage'
import { WorkspacePage } from '@/pages/WorkspacePage'
import { WorkspaceSettingsPage } from '@/pages/WorkspaceSettingsPage'
import { WorkspacesPage } from '@/pages/WorkspacesPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { ForgotPasswordPage, OAuthCallbackPage, ResetPasswordPage, VerifyEmailPage } from '@/pages/auth/TokenPages'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Don't retry "not found" or "forbidden": retrying won't change the answer.
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <BrowserRouter>
            <Routes>
              {/* Public pages */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/auth/callback" element={<OAuthCallbackPage />} />
              <Route path="/invite/:token" element={<InvitePage />} />

              {/* Logged-in pages */}
              <Route element={<AppLayout />}>
                <Route path="/" element={<WorkspacesPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/w/:wsId" element={<WorkspacePage />} />
                <Route path="/w/:wsId/settings" element={<WorkspaceSettingsPage />} />
                <Route path="/b/:boardId" element={<BoardPage />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </BrowserRouter>
          <Toaster richColors position="bottom-right" />
          <ReactQueryDevtools buttonPosition="bottom-left" />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
