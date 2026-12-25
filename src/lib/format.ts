import type { Activity, Role } from './types'

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })

export function timeAgo(iso: string) {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ]
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit)
  }
  return 'just now'
}

export function formatDue(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function dueStatus(iso: string | null): 'overdue' | 'soon' | 'later' | null {
  if (!iso) return null
  const diff = new Date(iso).getTime() - Date.now()
  if (diff < 0) return 'overdue'
  if (diff < 24 * 3600 * 1000) return 'soon'
  return 'later'
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

/** "yyyy-MM-ddTHH:mm" in local time, for <input type="datetime-local">. */
export function toLocalInput(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const roleRank: Record<Role, number> = { viewer: 1, member: 2, admin: 3, owner: 4 }
export const can = (role: Role | undefined, min: Role) => !!role && roleRank[role] >= roleRank[min]

/** Turns an activity row into a readable sentence. */
export function describeActivity(a: Activity): string {
  const d = a.data as Record<string, string | string[] | undefined>
  const q = (s?: unknown) => (s ? `"${s}"` : '')
  switch (a.action) {
    case 'board.created': return `created board ${q(d.name)}`
    case 'board.updated': return 'updated the board'
    case 'board.deleted': return `deleted board ${q(d.name)}`
    case 'list.created': return `added list ${q(d.name)}`
    case 'list.renamed': return `renamed a list to ${q(d.name)}`
    case 'list.moved': return `moved list ${q(d.name)}`
    case 'list.deleted': return `deleted list ${q(d.name)}`
    case 'card.created': return `added ${q(d.title)} to ${d.list}`
    case 'card.updated': return `updated ${(d.fields as string[] | undefined)?.join(', ') ?? 'details'} of ${q(d.title)}`
    case 'card.moved': return d.from_list === d.to_list ? `reordered ${q(d.title)}` : `moved ${q(d.title)} from ${d.from_list} to ${d.to_list}`
    case 'card.deleted': return `deleted card ${q(d.title)}`
    case 'comment.created': return `commented: ${q(d.excerpt)}`
    case 'comment.updated': return 'edited a comment'
    case 'comment.deleted': return 'deleted a comment'
    case 'attachment.added': return `attached ${q(d.file_name)}`
    case 'attachment.deleted': return `removed attachment ${q(d.file_name)}`
    case 'member.joined': return `joined as ${d.role}`
    case 'member.removed': return 'removed a member'
    case 'member.role_changed': return `changed a member's role to ${d.role}`
    default: return a.action
  }
}
