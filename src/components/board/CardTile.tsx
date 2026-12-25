import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Clock, MessageSquare, Paperclip } from 'lucide-react'
import { UserAvatar } from '@/components/UserAvatar'
import { dueStatus, formatDue } from '@/lib/format'
import type { Card } from '@/lib/types'
import { cn } from '@/lib/utils'

const dueColors = {
  overdue: 'bg-red-100 text-red-800',
  soon: 'bg-amber-100 text-amber-800',
  later: 'bg-muted text-muted-foreground',
}

export function CardTile({ card, onOpen, disabled }: { card: Card; onOpen: () => void; disabled: boolean }) {
  // useSortable makes this card draggable and a drop target among its siblings.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `card-${card.id}`,
    data: { type: 'card', card },
    disabled,
  })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e)
        if (e.key === 'Enter') onOpen()
      }}
      className={cn(
        'cursor-pointer rounded-lg border bg-card p-3 text-sm shadow-xs outline-none transition hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring',
        isDragging && 'opacity-40',
      )}
    >
      <CardTileBody card={card} />
    </div>
  )
}

/** The visual part, shared with the floating preview while dragging. */
export function CardTileBody({ card }: { card: Card }) {
  const due = dueStatus(card.due_date)
  const hasMeta = card.due_date || card.comment_count > 0 || card.attachment_count > 0 || card.assignee
  return (
    <>
      <div className="break-words">{card.title}</div>
      {hasMeta && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {due && (
            <span className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5', dueColors[due])}>
              <Clock className="size-3" /> {formatDue(card.due_date!)}
            </span>
          )}
          {card.comment_count > 0 && (
            <span className="inline-flex items-center gap-1"><MessageSquare className="size-3" /> {card.comment_count}</span>
          )}
          {card.attachment_count > 0 && (
            <span className="inline-flex items-center gap-1"><Paperclip className="size-3" /> {card.attachment_count}</span>
          )}
          <span className="flex-1" />
          {card.assignee && <UserAvatar user={card.assignee} size="sm" />}
        </div>
      )}
    </>
  )
}
