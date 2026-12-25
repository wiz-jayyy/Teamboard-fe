// Shapes of the JSON the API returns (see the backend's Swagger docs).

export type Role = 'owner' | 'admin' | 'member' | 'viewer'

export type User = {
  id: number
  email: string
  name: string
  avatar_url: string
  email_verified_at: string | null
  created_at: string
}

export type AuthResponse = {
  access_token: string
  expires_at: string
  user: User
}

export type Workspace = {
  id: number
  name: string
  owner_id: number
  role: Role
  created_at: string
}

export type Member = {
  workspace_id: number
  user_id: number
  role: Role
  joined_at: string
  user: User
}

export type Invitation = {
  id: number
  email: string
  role: Role
  expires_at: string
  created_at: string
  invited_by?: User
}

export type InvitationPreview = {
  workspace_name: string
  invited_by: string
  email: string
  role: Role
  expires_at: string
  expired: boolean
  accepted: boolean
}

export type Card = {
  id: number
  board_id: number
  list_id: number
  title: string
  description: string
  position: number
  due_date: string | null
  assignee_id: number | null
  version: number
  created_at: string
  updated_at: string
  assignee?: User
  attachments?: Attachment[]
  comment_count: number
  attachment_count: number
}

export type List = {
  id: number
  board_id: number
  name: string
  position: number
  cards: Card[]
}

export type Board = {
  id: number
  workspace_id: number
  name: string
  description: string
  created_at: string
  lists: List[]
}

export type Comment = {
  id: number
  card_id: number
  author_id: number
  body: string
  created_at: string
  updated_at: string
  author?: User
}

export type Attachment = {
  id: number
  card_id: number
  uploader_id: number
  file_name: string
  content_type: string
  size_bytes: number
  created_at: string
  uploader?: User
}

export type Activity = {
  id: number
  board_id: number | null
  actor_id: number
  action: string
  entity_type: string
  entity_id: number
  data: Record<string, unknown>
  created_at: string
  actor?: User
}

export type Page<T> = { data: T[]; next_cursor: number | null }

export type UploadTicket = {
  upload_url: string
  object_key: string
  headers: Record<string, string>
}

export type PresenceUser = { id: number; name: string; avatar_url: string }

export type RealtimeEvent = {
  type: string
  board_id: number
  actor_id?: number
  data?: Record<string, unknown> & { users?: PresenceUser[] }
}
