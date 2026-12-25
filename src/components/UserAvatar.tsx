import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'

type Props = {
  user: { name: string; avatar_url?: string }
  size?: 'sm' | 'md'
  className?: string
}

export function UserAvatar({ user, size = 'md', className }: Props) {
  return (
    <Avatar className={cn(size === 'sm' ? 'size-6 text-[10px]' : 'size-8 text-xs', className)} title={user.name}>
      {user.avatar_url && <AvatarImage src={user.avatar_url} alt={user.name} />}
      <AvatarFallback>{initials(user.name)}</AvatarFallback>
    </Avatar>
  )
}
