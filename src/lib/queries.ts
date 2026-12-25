// All server data goes through TanStack Query hooks defined here.
// Components never call fetch directly: they use these hooks, which handle
// caching, loading states and refetching after changes.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { del, get, patch, post } from './api'
import type {
  Activity, Attachment, Board, Card, Comment, Invitation, InvitationPreview, List,
  Member, Page, Role, UploadTicket, User, Workspace,
} from './types'

// Query keys: one place, so invalidation always matches.
export const keys = {
  workspaces: ['workspaces'] as const,
  workspace: (id: number) => ['workspace', id] as const,
  members: (id: number) => ['workspace', id, 'members'] as const,
  invitations: (id: number) => ['workspace', id, 'invitations'] as const,
  boards: (wsId: number) => ['workspace', wsId, 'boards'] as const,
  wsActivity: (id: number) => ['workspace', id, 'activity'] as const,
  search: (wsId: number, q: string) => ['workspace', wsId, 'search', q] as const,
  board: (id: number) => ['board', id] as const,
  boardActivity: (id: number) => ['board', id, 'activity'] as const,
  card: (id: number) => ['card', id] as const,
  comments: (cardId: number) => ['card', cardId, 'comments'] as const,
}

// ---------- Auth ----------

export const useVerifyEmail = () => useMutation({ mutationFn: (token: string) => post('/v1/auth/verify-email', { token }) })
export const useResendVerification = () => useMutation({ mutationFn: () => post('/v1/auth/resend-verification') })
export const useForgotPassword = () => useMutation({ mutationFn: (email: string) => post('/v1/auth/forgot-password', { email }) })
export const useResetPassword = () =>
  useMutation({ mutationFn: (v: { token: string; password: string }) => post('/v1/auth/reset-password', v) })
export const useUpdateProfile = () => useMutation({ mutationFn: (name: string) => patch<User>('/v1/auth/me', { name }) })
export const useProviders = () =>
  useQuery({ queryKey: ['providers'], queryFn: () => get<{ providers: string[] }>('/v1/auth/providers').then((r) => r.providers), staleTime: Infinity })

// ---------- Workspaces ----------

export const useWorkspaces = () =>
  useQuery({ queryKey: keys.workspaces, queryFn: () => get<{ data: Workspace[] }>('/v1/workspaces').then((r) => r.data) })

export const useWorkspace = (id: number) =>
  useQuery({ queryKey: keys.workspace(id), queryFn: () => get<Workspace>(`/v1/workspaces/${id}`) })

export function useCreateWorkspace() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => post<Workspace>('/v1/workspaces', { name }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.workspaces }),
  })
}

export function useRenameWorkspace(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => patch<Workspace>(`/v1/workspaces/${id}`, { name }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.workspace(id) })
      void qc.invalidateQueries({ queryKey: keys.workspaces })
    },
  })
}

export function useDeleteWorkspace() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => del(`/v1/workspaces/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.workspaces }),
  })
}

export const useMembers = (wsId: number) =>
  useQuery({ queryKey: keys.members(wsId), queryFn: () => get<{ data: Member[] }>(`/v1/workspaces/${wsId}/members`).then((r) => r.data) })

export function useChangeRole(wsId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { userId: number; role: Role }) => patch(`/v1/workspaces/${wsId}/members/${v.userId}`, { role: v.role }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.members(wsId) }),
  })
}

export function useRemoveMember(wsId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (userId: number) => del(`/v1/workspaces/${wsId}/members/${userId}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.members(wsId) })
      void qc.invalidateQueries({ queryKey: keys.workspaces })
    },
  })
}

export const useInvitations = (wsId: number, enabled: boolean) =>
  useQuery({
    queryKey: keys.invitations(wsId),
    queryFn: () => get<{ data: Invitation[] }>(`/v1/workspaces/${wsId}/invitations`).then((r) => r.data),
    enabled,
  })

export function useInvite(wsId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { email: string; role: Role }) => post<Invitation>(`/v1/workspaces/${wsId}/invitations`, v),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.invitations(wsId) }),
  })
}

export function useRevokeInvitation(wsId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => del(`/v1/workspaces/${wsId}/invitations/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.invitations(wsId) }),
  })
}

export const useInvitationPreview = (token: string) =>
  useQuery({ queryKey: ['invitation', token], queryFn: () => get<InvitationPreview>(`/v1/invitations/${token}`), retry: false })

export function useAcceptInvitation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (token: string) => post<{ workspace_id: number }>(`/v1/invitations/${token}/accept`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.workspaces }),
  })
}

export const useSearch = (wsId: number, q: string) =>
  useQuery({
    queryKey: keys.search(wsId, q),
    queryFn: () => get<{ data: Card[] }>(`/v1/workspaces/${wsId}/search?q=${encodeURIComponent(q)}`).then((r) => r.data),
    enabled: q.trim().length > 0,
    placeholderData: (prev) => prev,
  })

// ---------- Activity (cursor pagination -> infinite query) ----------

function useActivity(key: readonly unknown[], path: string) {
  return useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => get<Page<Activity>>(`${path}?limit=20${pageParam ? `&before=${pageParam}` : ''}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  })
}
export const useBoardActivity = (id: number) => useActivity(keys.boardActivity(id), `/v1/boards/${id}/activity`)
export const useWorkspaceActivity = (id: number) => useActivity(keys.wsActivity(id), `/v1/workspaces/${id}/activity`)

// ---------- Boards ----------

export const useBoards = (wsId: number) =>
  useQuery({ queryKey: keys.boards(wsId), queryFn: () => get<{ data: Board[] }>(`/v1/workspaces/${wsId}/boards`).then((r) => r.data) })

export function useCreateBoard(wsId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { name: string; description?: string }) =>
      // The Idempotency-Key makes a double-click or network retry safe.
      post<Board>(`/v1/workspaces/${wsId}/boards`, v, { 'Idempotency-Key': crypto.randomUUID() }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.boards(wsId) }),
  })
}

export const useBoard = (id: number) =>
  useQuery({ queryKey: keys.board(id), queryFn: () => get<Board>(`/v1/boards/${id}`) })

/** Shared helper: after any board change, refetch the board and its activity. */
function useBoardMutation<V, R>(boardId: number, fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: keys.board(boardId) })
      void qc.invalidateQueries({ queryKey: keys.boardActivity(boardId) })
    },
  })
}

export const useUpdateBoard = (boardId: number) =>
  useBoardMutation(boardId, (v: { name?: string; description?: string }) => patch<Board>(`/v1/boards/${boardId}`, v))

export const useDeleteBoard = (boardId: number) => useBoardMutation(boardId, () => del(`/v1/boards/${boardId}`))

// ---------- Lists ----------

export const useCreateList = (boardId: number) =>
  useBoardMutation(boardId, (name: string) => post<List>(`/v1/boards/${boardId}/lists`, { name }))

export const useRenameList = (boardId: number) =>
  useBoardMutation(boardId, (v: { id: number; name: string }) => patch<List>(`/v1/lists/${v.id}`, { name: v.name }))

export const useDeleteList = (boardId: number) => useBoardMutation(boardId, (id: number) => del(`/v1/lists/${id}`))

export function useMoveList(boardId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: number; index: number }) => post<List>(`/v1/lists/${v.id}/move`, { index: v.index }),
    // Optimistic update: reorder on screen right away, roll back on error.
    onMutate: async ({ id, index }) => {
      await qc.cancelQueries({ queryKey: keys.board(boardId) })
      const prev = qc.getQueryData<Board>(keys.board(boardId))
      if (prev) {
        const lists = prev.lists.filter((l) => l.id !== id)
        lists.splice(index, 0, prev.lists.find((l) => l.id === id)!)
        qc.setQueryData<Board>(keys.board(boardId), { ...prev, lists })
      }
      return { prev }
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(keys.board(boardId), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.board(boardId) }),
  })
}

// ---------- Cards ----------

export const useCreateCard = (boardId: number) =>
  useBoardMutation(boardId, (v: { listId: number; title: string }) =>
    post<Card>(`/v1/lists/${v.listId}/cards`, { title: v.title }, { 'Idempotency-Key': crypto.randomUUID() }))

export function useMoveCard(boardId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: number; listId: number; index: number }) =>
      post<Card>(`/v1/cards/${v.id}/move`, { list_id: v.listId, index: v.index }),
    onMutate: async ({ id, listId, index }) => {
      await qc.cancelQueries({ queryKey: keys.board(boardId) })
      const prev = qc.getQueryData<Board>(keys.board(boardId))
      if (prev) qc.setQueryData<Board>(keys.board(boardId), moveCardLocally(prev, id, listId, index))
      return { prev }
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(keys.board(boardId), ctx.prev),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: keys.board(boardId) })
      void qc.invalidateQueries({ queryKey: keys.boardActivity(boardId) })
    },
  })
}

export function moveCardLocally(board: Board, cardId: number, toListId: number, index: number): Board {
  let moving: Card | undefined
  const without = board.lists.map((l) => {
    const found = l.cards.find((c) => c.id === cardId)
    if (found) moving = found
    return { ...l, cards: l.cards.filter((c) => c.id !== cardId) }
  })
  if (!moving) return board
  return {
    ...board,
    lists: without.map((l) => {
      if (l.id !== toListId) return l
      const cards = [...l.cards]
      cards.splice(index, 0, { ...moving!, list_id: toListId })
      return { ...l, cards }
    }),
  }
}

export const useCard = (id: number | null) =>
  useQuery({ queryKey: keys.card(id ?? 0), queryFn: () => get<Card>(`/v1/cards/${id}`), enabled: !!id })

export type CardPatch = {
  version: number
  title?: string
  description?: string
  due_date?: string | null
  assignee_id?: number | null
}

export function useUpdateCard(boardId: number, cardId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: CardPatch) => patch<Card>(`/v1/cards/${cardId}`, v),
    onSuccess: (card) => qc.setQueryData(keys.card(cardId), card),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: keys.board(boardId) })
      void qc.invalidateQueries({ queryKey: keys.boardActivity(boardId) })
    },
  })
}

export const useDeleteCard = (boardId: number) => useBoardMutation(boardId, (id: number) => del(`/v1/cards/${id}`))

// ---------- Comments ----------

export const useComments = (cardId: number) =>
  useInfiniteQuery({
    queryKey: keys.comments(cardId),
    queryFn: ({ pageParam }) => get<Page<Comment>>(`/v1/cards/${cardId}/comments?limit=20${pageParam ? `&before=${pageParam}` : ''}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  })

function useCommentMutation<V, R>(boardId: number, cardId: number, fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.comments(cardId) })
      void qc.invalidateQueries({ queryKey: keys.board(boardId) })
    },
  })
}

export const useAddComment = (boardId: number, cardId: number) =>
  useCommentMutation(boardId, cardId, (body: string) =>
    post<Comment>(`/v1/cards/${cardId}/comments`, { body }, { 'Idempotency-Key': crypto.randomUUID() }))
export const useEditComment = (boardId: number, cardId: number) =>
  useCommentMutation(boardId, cardId, (v: { id: number; body: string }) => patch<Comment>(`/v1/comments/${v.id}`, { body: v.body }))
export const useDeleteComment = (boardId: number, cardId: number) =>
  useCommentMutation(boardId, cardId, (id: number) => del(`/v1/comments/${id}`))

// ---------- Attachments ----------

/** Upload in 3 steps: ask the API for a presigned URL, PUT the file straight
 *  to storage, then tell the API the upload is done. */
export function useUploadAttachment(boardId: number, cardId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (file: File) => {
      const contentType = file.type || 'application/octet-stream'
      const ticket = await post<UploadTicket>(`/v1/cards/${cardId}/attachments/presign`, {
        file_name: file.name, content_type: contentType, size: file.size,
      })
      const put = await fetch(ticket.upload_url, { method: 'PUT', headers: ticket.headers, body: file })
      if (!put.ok) throw new Error(`Upload failed (${put.status})`)
      return post<Attachment>(`/v1/cards/${cardId}/attachments`, {
        object_key: ticket.object_key, file_name: file.name, content_type: contentType,
      })
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.card(cardId) })
      void qc.invalidateQueries({ queryKey: keys.board(boardId) })
    },
  })
}

export function useDeleteAttachment(boardId: number, cardId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => del(`/v1/attachments/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.card(cardId) })
      void qc.invalidateQueries({ queryKey: keys.board(boardId) })
    },
  })
}

export async function openAttachment(id: number) {
  const { url } = await get<{ url: string }>(`/v1/attachments/${id}/url`)
  window.open(url, '_blank', 'noopener')
}
