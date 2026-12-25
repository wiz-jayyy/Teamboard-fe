import { LogOut, Settings, User as UserIcon } from 'lucide-react'
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { UserAvatar } from '@/components/UserAvatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useResendVerification } from '@/lib/queries'

/** Layout for logged-in pages. Redirects to /login when not signed in. */
export function AppLayout() {
  const { user, status, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const resend = useResendVerification()

  if (status === 'loading') {
    return <div className="flex h-screen items-center justify-center text-muted-foreground">Loading…</div>
  }
  if (!user) {
    // Remember where they were going, so login can send them back.
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-4 border-b bg-background px-4">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <span className="grid size-7 place-items-center rounded-md bg-primary text-sm text-primary-foreground">T</span>
          TeamBoard
        </Link>
        <div className="flex-1" />
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-2" />}>
            <UserAvatar user={user} size="sm" />
            <span className="hidden sm:inline">{user.name}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="font-normal">
                <div className="text-sm font-medium text-foreground">{user.name}</div>
                <div className="truncate text-xs text-muted-foreground">{user.email}</div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate('/profile')}>
              <UserIcon /> Profile
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate('/')}>
              <Settings /> Workspaces
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => void logout().then(() => navigate('/login'))}>
              <LogOut /> Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {!user.email_verified_at && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-b bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Please verify your email address. Check your inbox (locally: http://localhost:8025).
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0 text-amber-900 underline"
            disabled={resend.isPending}
            onClick={() =>
              resend.mutate(undefined, {
                onSuccess: () => toast.success('Verification email sent'),
                onError: (e) => toast.error(errorMessage(e)),
              })
            }
          >
            Resend email
          </Button>
        </div>
      )}

      <main className="flex flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  )
}
