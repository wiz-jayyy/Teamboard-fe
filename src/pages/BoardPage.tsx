import { ButtonLink } from '@/components/ButtonLink'
import {
  closestCorners, DndContext, DragOverlay, KeyboardSensor, PointerSensor, useSensor, useSensors,
  type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { arrayMove, horizontalListSortingStrategy, SortableContext, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { Activity as ActivityIcon, ArrowLeft, MoreHorizontal, Plus, Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ActivityFeed } from '@/components/board/ActivityFeed'
import { BoardColumn } from '@/components/board/BoardColumn'
import { CardDialog } from '@/components/board/CardDialog'
import { CardTileBody } from '@/components/board/CardTile'
import { UserAvatar } from '@/components/UserAvatar'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useBoardSocket, type SocketStatus } from '@/hooks/useBoardSocket'
import { errorMessage } from '@/lib/api'
import { can } from '@/lib/format'
import {
  keys, moveCardLocally, useBoard, useBoardActivity, useCreateList, useDeleteBoard, useMoveCard, useMoveList,
  useUpdateBoard, useWorkspace,
} from '@/lib/queries'
import type { Board, Card, List } from '@/lib/types'
import { cn } from '@/lib/utils'
import { NotFound } from './NotFoundPage'

export function BoardPage() {
  const boardId = Number(useParams().boardId)
  const [params, setParams] = useSearchParams()
  const openCardId = Number(params.get('card')) || null
  const { data: board, error, isLoading } = useBoard(boardId)
  const { data: ws } = useWorkspace(board?.workspace_id ?? 0)
  const { viewers, status } = useBoardSocket(boardId, openCardId)
  const canEdit = can(ws?.role, 'member')

  // The open card lives in the URL (?card=12), so links to a card work and
  // the browser's back button closes the dialog.
  const openCard = (id: number) => setParams({ card: String(id) })
  const closeCard = useCallback(() => setParams({}), [setParams])

  if (error) return <NotFound />
  if (isLoading || !board) {
    return (
      <div className="flex gap-4 p-6">
        {[1, 2, 3].map((i) => <Skeleton key={i} className="h-64 w-72" />)}
      </div>
    )
  }

  const openList = board.lists.find((l) => l.cards.some((c) => c.id === openCardId))

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BoardHeader board={board} canEdit={canEdit} isAdmin={can(ws?.role, 'admin')} viewers={viewers} status={status} />
      <BoardCanvas board={board} canEdit={canEdit} onOpenCard={openCard} />
      <CardDialog
        cardId={openCardId}
        boardId={boardId}
        workspaceId={board.workspace_id}
        role={ws?.role}
        listName={openList?.name}
        onClose={closeCard}
      />
    </div>
  )
}

// ---------- Header ----------

function BoardHeader({ board, canEdit, isAdmin, viewers, status }: {
  board: Board; canEdit: boolean; isAdmin: boolean; viewers: { id: number; name: string; avatar_url: string }[]; status: SocketStatus
}) {
  const navigate = useNavigate()
  const update = useUpdateBoard(board.id)
  const remove = useDeleteBoard(board.id)
  const activity = useBoardActivity(board.id)

  return (
    <div className="flex flex-wrap items-center gap-3 border-b bg-background px-4 py-2">
      <ButtonLink variant="ghost" size="icon-sm" to={`/w/${board.workspace_id}`} aria-label="Back to workspace">
        <ArrowLeft />
      </ButtonLink>
      {/* Uncontrolled input; key= resets it when the name changes elsewhere. */}
      <Input
        key={board.name}
        defaultValue={board.name}
        disabled={!canEdit}
        onBlur={(e) => {
          const name = e.target.value
          if (name.trim() && name !== board.name) update.mutate({ name })
        }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        className="h-8 w-auto max-w-sm border-transparent text-lg font-semibold shadow-none hover:border-input disabled:opacity-100"
        aria-label="Board name"
        maxLength={120}
      />
      <div className="flex-1" />

      <div className="flex items-center gap-2" title={`Realtime: ${status}`}>
        <span className={cn('size-2 rounded-full', status === 'live' ? 'bg-green-500' : status === 'connecting' ? 'bg-amber-400' : 'bg-red-500')} />
        <div className="flex -space-x-1.5">
          {viewers.map((v) => <UserAvatar key={v.id} user={v} size="sm" className="ring-2 ring-background" />)}
        </div>
      </div>

      <Sheet>
        <SheetTrigger render={<Button variant="outline" size="sm" />}>
          <ActivityIcon /> Activity
        </SheetTrigger>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Board activity</SheetTitle></SheetHeader>
          <div className="px-4 pb-4"><ActivityFeed query={activity} /></div>
        </SheetContent>
      </Sheet>

      {isAdmin && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Board actions" />}>
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                if (confirm(`Delete board "${board.name}"?`)) {
                  remove.mutate(undefined, { onSuccess: () => navigate(`/w/${board.workspace_id}`), onError: (e) => toast.error(errorMessage(e)) })
                }
              }}
            >
              <Trash2 /> Delete board
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

// ---------- Drag and drop canvas ----------

type DragItem = { type: 'card'; card: Card } | { type: 'list'; list: List }

/** Finds a card's list and index in a set of columns. */
function locate(columns: List[], cardId: number) {
  for (const list of columns) {
    const index = list.cards.findIndex((c) => c.id === cardId)
    if (index >= 0) return { listId: list.id, index }
  }
  return null
}

function BoardCanvas({ board, canEdit, onOpenCard }: { board: Board; canEdit: boolean; onOpenCard: (id: number) => void }) {
  const qc = useQueryClient()
  const moveCard = useMoveCard(board.id)
  const moveList = useMoveList(board.id)

  // While dragging we work on a local copy of the columns (dragColumns), so
  // cards can jump between lists under the pointer. Otherwise we show the
  // server data. When the drop finishes, the final order is written into
  // the query cache right away, so nothing flickers back.
  const [dragColumns, setColumns] = useState<List[] | null>(null)
  const columns = dragColumns ?? board.lists
  const [active, setActive] = useState<DragItem | null>(null)
  const startPos = useRef<{ listId: number; index: number } | null>(null)
  const finish = (lists: List[] | null) => {
    if (lists) qc.setQueryData<Board>(keys.board(board.id), (b) => (b ? { ...b, lists } : b))
    setColumns(null)
    setActive(null)
  }

  const sensors = useSensors(
    // Require a 5px move before dragging, so a click still opens the card.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    // Keyboard dragging: focus a card, Space to pick up, arrows to move, Space to drop.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const onDragStart = ({ active }: DragStartEvent) => {
    const item = active.data.current as DragItem
    setActive(item)
    setColumns(board.lists)
    if (item.type === 'card') startPos.current = locate(columns, item.card.id)
  }

  // Moving a card over another list: move it there in the local copy.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    const item = active.data.current as DragItem | undefined
    if (!over || item?.type !== 'card') return
    const overData = over.data.current as { type: string; card?: Card; listId?: number; list?: List } | undefined
    const from = locate(columns, item.card.id)
    const toListId = overData?.type === 'card' ? overData.card!.list_id : overData?.type === 'list-drop' ? overData.listId : overData?.list?.id
    if (!from || !toListId || from.listId === toListId) return
    const target = columns.find((l) => l.id === toListId)!
    const overIndex = overData?.type === 'card' ? target.cards.findIndex((c) => c.id === overData.card!.id) : target.cards.length
    setColumns(moveCardLocally({ ...board, lists: columns }, item.card.id, toListId, Math.max(0, overIndex)).lists)
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const item = active.data.current as DragItem
    if (!over) return finish(null)

    if (item.type === 'list') {
      const from = columns.findIndex((l) => l.id === item.list.id)
      const overList = (over.data.current as { list?: List; listId?: number; card?: Card } | undefined)
      const overId = overList?.list?.id ?? overList?.listId ?? overList?.card?.list_id
      const to = columns.findIndex((l) => l.id === overId)
      if (from === to || to < 0) return finish(null)
      finish(arrayMove(columns, from, to))
      moveList.mutate({ id: item.list.id, index: to }, { onError: (e) => toast.error(errorMessage(e)) })
      return
    }

    // Card: reorder within its (possibly new) list, then save if it moved.
    let cols = columns
    const now = locate(cols, item.card.id)!
    const overCard = (over.data.current as { card?: Card } | undefined)?.card
    if (overCard && overCard.id !== item.card.id) {
      const list = cols.find((l) => l.id === now.listId)!
      const overIndex = list.cards.findIndex((c) => c.id === overCard.id)
      if (overIndex >= 0 && overIndex !== now.index) {
        cols = cols.map((l) => (l.id === list.id ? { ...l, cards: arrayMove(l.cards, now.index, overIndex) } : l))
      }
    }
    const end = locate(cols, item.card.id)!
    const start = startPos.current
    finish(cols)
    if (!start || start.listId !== end.listId || start.index !== end.index) {
      moveCard.mutate({ id: item.card.id, listId: end.listId, index: end.index }, { onError: (e) => toast.error(errorMessage(e)) })
    }
  }

  return (
    <div className="flex min-h-0 flex-1 items-start gap-3 overflow-x-auto p-4">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => finish(null)}
      >
        <SortableContext items={columns.map((l) => `list-${l.id}`)} strategy={horizontalListSortingStrategy}>
          {columns.map((list) => (
            <BoardColumn key={list.id} list={list} boardId={board.id} canEdit={canEdit} onOpenCard={onOpenCard} />
          ))}
        </SortableContext>
        <DragOverlay>
          {active?.type === 'card' && (
            <div className="w-68 rotate-2 rounded-lg border bg-card p-3 text-sm shadow-lg"><CardTileBody card={active.card} /></div>
          )}
          {active?.type === 'list' && (
            <div className="w-72 rotate-1 rounded-xl bg-muted p-3 text-sm font-semibold shadow-lg">{active.list.name}</div>
          )}
        </DragOverlay>
      </DndContext>
      {canEdit && <AddList boardId={board.id} />}
    </div>
  )
}

function AddList({ boardId }: { boardId: number }) {
  const [name, setName] = useState('')
  const create = useCreateList(boardId)
  return (
    <form
      className="w-72 shrink-0 space-y-2 rounded-xl bg-muted/50 p-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        setName('')
        create.mutate(name, { onError: (err) => { setName((c) => c || name); toast.error(errorMessage(err)) } })
      }}
    >
      <Input placeholder="New list name" value={name} onChange={(e) => setName(e.target.value)} className="bg-background" maxLength={120} />
      <Button type="submit" size="sm" variant="secondary" disabled={!name.trim() || create.isPending}>
        <Plus /> Add list
      </Button>
    </form>
  )
}
