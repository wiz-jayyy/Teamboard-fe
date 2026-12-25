import { useDroppable } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, MoreHorizontal, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { errorMessage } from '@/lib/api'
import { useCreateCard, useDeleteList, useRenameList } from '@/lib/queries'
import type { List } from '@/lib/types'
import { cn } from '@/lib/utils'
import { CardTile } from './CardTile'

type Props = {
  list: List
  boardId: number
  canEdit: boolean
  onOpenCard: (id: number) => void
}

export function BoardColumn({ list, boardId, canEdit, onOpenCard }: Props) {
  const sortable = useSortable({ id: `list-${list.id}`, data: { type: 'list', list }, disabled: !canEdit })
  // A separate drop zone, so cards can be dropped into an empty list.
  const drop = useDroppable({ id: `drop-${list.id}`, data: { type: 'list-drop', listId: list.id } })

  return (
    <div
      ref={sortable.setNodeRef}
      style={{ transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition }}
      className={cn('flex max-h-full w-72 shrink-0 flex-col rounded-xl bg-muted/70 p-2', sortable.isDragging && 'opacity-40')}
    >
      <ColumnHeader list={list} boardId={boardId} canEdit={canEdit} dragHandle={{ ...sortable.attributes, ...sortable.listeners }} />

      <div ref={drop.setNodeRef} className="flex min-h-10 flex-col gap-2 overflow-y-auto px-1 pb-1">
        <SortableContext items={list.cards.map((c) => `card-${c.id}`)} strategy={verticalListSortingStrategy}>
          {list.cards.map((card) => (
            <CardTile key={card.id} card={card} disabled={!canEdit} onOpen={() => onOpenCard(card.id)} />
          ))}
        </SortableContext>
      </div>

      {canEdit && <AddCard listId={list.id} boardId={boardId} />}
    </div>
  )
}

function ColumnHeader({ list, boardId, canEdit, dragHandle }: {
  list: List; boardId: number; canEdit: boolean; dragHandle: Record<string, unknown>
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(list.name)
  const rename = useRenameList(boardId)
  const remove = useDeleteList(boardId)

  const save = () => {
    setEditing(false)
    if (name.trim() && name !== list.name) {
      rename.mutate({ id: list.id, name }, { onError: (e) => toast.error(errorMessage(e)) })
    } else setName(list.name)
  }

  return (
    <div className="mb-2 flex items-center gap-1 px-1">
      {canEdit && (
        <button {...dragHandle} className="cursor-grab text-muted-foreground hover:text-foreground" aria-label={`Drag list ${list.name}`}>
          <GripVertical className="size-4" />
        </button>
      )}
      {editing ? (
        <Input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save()
            if (e.key === 'Escape') { setName(list.name); setEditing(false) }
          }}
          className="h-7"
          maxLength={120}
        />
      ) : (
        <button className="flex-1 truncate text-left text-sm font-semibold" disabled={!canEdit} onClick={() => setEditing(true)}>
          <span>{list.name}</span> <span className="ml-1 font-normal text-muted-foreground">{list.cards.length}</span>
        </button>
      )}
      {canEdit && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="List actions" />}>
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                if (confirm(`Delete "${list.name}" and its ${list.cards.length} cards?`)) remove.mutate(list.id)
              }}
            >
              <Trash2 /> Delete list
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

function AddCard({ listId, boardId }: { listId: number; boardId: number }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const create = useCreateCard(boardId)

  const submit = () => {
    if (!title.trim()) return
    // Clear right away so the next title can be typed while this one saves.
    // (Clearing in onSuccess could wipe text typed in the meantime.)
    setTitle('')
    create.mutate(
      { listId, title },
      {
        onError: (e) => {
          setTitle((current) => current || title) // give the text back
          toast.error(errorMessage(e))
        },
      },
    )
  }

  if (!open) {
    return (
      <Button variant="ghost" size="sm" className="mt-1 justify-start text-muted-foreground" onClick={() => setOpen(true)}>
        <Plus /> Add a card
      </Button>
    )
  }
  return (
    <div className="mt-1 space-y-2 px-1">
      <Textarea
        autoFocus
        placeholder="Card title"
        value={title}
        maxLength={200}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() }
          if (e.key === 'Escape') setOpen(false)
        }}
        className="min-h-16 bg-card"
      />
      <div className="flex gap-2">
        <Button size="sm" onClick={submit} disabled={create.isPending}>Add card</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  )
}
