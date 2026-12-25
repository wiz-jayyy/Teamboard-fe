import { ButtonLink } from '@/components/ButtonLink'
import { LayoutDashboard, Plus, Search, Settings } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ActivityFeed } from '@/components/board/ActivityFeed'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { errorMessage } from '@/lib/api'
import { can } from '@/lib/format'
import { useBoards, useCreateBoard, useSearch, useWorkspace, useWorkspaceActivity } from '@/lib/queries'
import { NotFound } from './NotFoundPage'

export function WorkspacePage() {
  const wsId = Number(useParams().wsId)
  const { data: ws, error } = useWorkspace(wsId)
  const { data: boards, isLoading } = useBoards(wsId)
  const activity = useWorkspaceActivity(wsId)

  if (error) return <NotFound />

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 p-6 lg:grid-cols-[1fr_300px]">
      <div>
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{ws?.name ?? '…'}</h1>
          {ws && <Badge variant="secondary" className="capitalize">{ws.role}</Badge>}
          <div className="flex-1" />
          <ButtonLink variant="outline" to={`/w/${wsId}/settings`}>
            <Settings /> Members & settings
          </ButtonLink>
          {can(ws?.role, 'member') && <CreateBoardDialog wsId={wsId} />}
        </div>

        <CardSearch wsId={wsId} />

        <h2 className="mb-3 mt-6 text-sm font-medium text-muted-foreground">Boards</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {isLoading && Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-24" />)}
          {boards?.length === 0 && <p className="text-muted-foreground">No boards yet.</p>}
          {boards?.map((b) => (
            <Link key={b.id} to={`/b/${b.id}`}>
              <Card className="h-full transition hover:border-primary/40 hover:shadow-md">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <LayoutDashboard className="size-4 text-muted-foreground" /> {b.name}
                  </CardTitle>
                  {b.description && <CardDescription className="line-clamp-2">{b.description}</CardDescription>}
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </div>

      <aside className="rounded-lg border bg-background p-4">
        <h2 className="mb-3 font-medium">Recent activity</h2>
        <ActivityFeed query={activity} />
      </aside>
    </div>
  )
}

function CardSearch({ wsId }: { wsId: number }) {
  const [q, setQ] = useState('')
  // useDeferredValue keeps typing smooth: the search runs on the latest
  // value once React has a moment, instead of on every keystroke.
  const deferred = useDeferredValue(q)
  const { data: results, isFetching } = useSearch(wsId, deferred)
  const navigate = useNavigate()

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
      <Input className="pl-9" placeholder="Search cards in this workspace…" value={q} onChange={(e) => setQ(e.target.value)} />
      {q.trim() && (
        <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-md border bg-popover shadow-md">
          {results?.length === 0 && !isFetching && <p className="p-3 text-sm text-muted-foreground">No cards found.</p>}
          {results?.map((c) => (
            <button
              key={c.id}
              className="block w-full px-3 py-2 text-left text-sm hover:bg-muted"
              onClick={() => navigate(`/b/${c.board_id}?card=${c.id}`)}
            >
              <div className="font-medium">{c.title}</div>
              {c.description && <div className="truncate text-xs text-muted-foreground">{c.description}</div>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function CreateBoardDialog({ wsId }: { wsId: number }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const create = useCreateBoard(wsId)
  const navigate = useNavigate()

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus /> New board
      </DialogTrigger>
      <DialogContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            create.mutate(
              { name, description },
              {
                onSuccess: (b) => navigate(`/b/${b.id}`),
                onError: (err) => toast.error(errorMessage(err)),
              },
            )
          }}
        >
          <DialogHeader>
            <DialogTitle>New board</DialogTitle>
          </DialogHeader>
          <Input placeholder="Board name" value={name} onChange={(e) => setName(e.target.value)} autoFocus required maxLength={120} />
          <Textarea placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} />
          <DialogFooter>
            <Button type="submit" disabled={create.isPending || !name.trim()}>Create board</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
