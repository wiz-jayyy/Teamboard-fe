# TeamBoard FE

React frontend for TeamBoard, a collaborative Kanban board. The API lives in a separate repository (`teamboard-be`). This UI is deliberately thin: most of the logic is in the Go backend.

**Stack:** React 19 · TypeScript · Vite · React Router · TanStack Query · Tailwind CSS · shadcn/ui (Base UI) · React Hook Form + Zod · dnd-kit · sonner

## Run locally

Start the backend first (in `teamboard-be`: `make up && make dev`), then:

```bash
npm install
cp .env.example .env.local   # sets VITE_API_URL=http://localhost:8080
npm run dev                  # http://localhost:5173
```

| URL | What |
|---|---|
| http://localhost:5173 | The app |
| http://localhost:8025 | Mailpit: verification, reset and invitation emails land here |
| http://localhost:8080/swagger/index.html | API docs |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and build to `dist/` |
| `npm run lint` | Lint with oxlint |
| `npm run preview` | Serve the production build |

## Features

- Sign up, log in, log out; GitHub/Google buttons appear when the backend has OAuth configured
- Email verification, forgot password / reset password (links from Mailpit)
- Workspaces: create, rename, delete; members with roles (owner, admin, member, viewer); invite by email
- Boards with lists and cards; drag and drop cards and lists (mouse or keyboard: focus a card, Space, arrows, Space)
- Card details: title, description, assignee, due date, comments, file attachments
- Live updates: changes by others appear instantly; avatars show who else is viewing the board
- Workspace search (Postgres full-text) and activity feeds
- The UI follows your role: viewers get a read-only board

## How it talks to the API

| Concern | Where | How |
|---|---|---|
| Requests | `src/lib/api.ts` | `fetch` wrapper: adds `Authorization: Bearer <access token>`, sends cookies, turns `{error, message}` into `ApiError` |
| Session | `src/lib/auth.tsx` | The access token is kept **in memory only**. The refresh token is an httpOnly cookie that JavaScript cannot read. On page load and on any 401, the app calls `POST /v1/auth/refresh` once (shared by all waiting requests) and retries the request |
| Server data | `src/lib/queries.ts` | Every endpoint is a TanStack Query hook. Mutations invalidate the affected queries. Card and list moves are **optimistic**: they reorder on screen immediately and roll back on error |
| Realtime | `src/hooks/useBoardSocket.ts` | WebSocket `/v1/boards/:id/ws?token=…`. Each event refetches the board; `presence` events update the avatars. Reconnects with exponential backoff (1s → 30s) and gets a fresh token first |
| Conflicts | `CardDialog.tsx` | Every card save sends `version`. A `409` means someone else saved first: the card reloads and a warning is shown, so nobody's change is silently overwritten |
| Duplicates | `queries.ts` | Create calls send an `Idempotency-Key` header, so a double-click or retry doesn't create two cards |
| Uploads | `useUploadAttachment` | 1) ask the API for a presigned URL, 2) `PUT` the file straight to S3 storage, 3) confirm with the API. The file never passes through the Go server |

## Project layout

```
src/
  main.tsx                  routes and providers
  lib/
    api.ts                  fetch wrapper and token refresh
    auth.tsx                AuthProvider / useAuth
    queries.ts              all TanStack Query hooks
    types.ts                API response types
    format.ts               dates, sizes, role checks, activity sentences
  hooks/useBoardSocket.ts   realtime + presence
  components/
    layout/AppLayout.tsx    header, user menu, verify-email banner, login guard
    board/                  BoardColumn, CardTile, CardDialog, ActivityFeed
    ui/                     shadcn/ui components (generated)
  pages/
    auth/                   login, register, verify, forgot/reset, OAuth callback
    WorkspacesPage, WorkspacePage, WorkspaceSettingsPage, BoardPage, MiscPages (invite, profile), NotFoundPage
```

## Routes

| Path | Page |
|---|---|
| `/login`, `/register` | Auth (support `?next=` to return where you were) |
| `/verify-email?token=`, `/forgot-password`, `/reset-password?token=` | Email flows |
| `/auth/callback` | Landing page after GitHub/Google login |
| `/invite/:token` | Accept an invitation (works logged in or out) |
| `/` | Your workspaces |
| `/w/:id`, `/w/:id/settings` | Workspace boards, search, activity; members and invitations |
| `/b/:id?card=:cardId` | Board; `?card=` opens a card (deep links from emails work) |
| `/profile` | Change your name |
