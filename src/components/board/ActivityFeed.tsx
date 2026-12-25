import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query'
import { UserAvatar } from '@/components/UserAvatar'
import { Button } from '@/components/ui/button'
import { describeActivity, timeAgo } from '@/lib/format'
import type { Activity, Page } from '@/lib/types'

type Props = { query: UseInfiniteQueryResult<InfiniteData<Page<Activity>>> }

/** Activity list with "Load more" (cursor pagination from the API). */
export function ActivityFeed({ query }: Props) {
  const items = query.data?.pages.flatMap((p) => p.data) ?? []

  if (query.isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>
  if (items.length === 0) return <p className="text-sm text-muted-foreground">Nothing yet.</p>

  return (
    <div className="space-y-3">
      {items.map((a) => (
        <div key={a.id} className="flex gap-2 text-sm">
          <UserAvatar user={a.actor ?? { name: '?' }} size="sm" className="mt-0.5 shrink-0" />
          <div className="min-w-0">
            <span className="font-medium">{a.actor?.name}</span> <span className="break-words">{describeActivity(a)}</span>
            <div className="text-xs text-muted-foreground">{timeAgo(a.created_at)}</div>
          </div>
        </div>
      ))}
      {query.hasNextPage && (
        <Button variant="ghost" size="sm" className="w-full" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          {query.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </Button>
      )}
    </div>
  )
}
