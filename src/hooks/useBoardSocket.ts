import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { API_URL, getAccessToken, refreshSession } from '@/lib/api'
import { keys } from '@/lib/queries'
import type { PresenceUser, RealtimeEvent } from '@/lib/types'

export type SocketStatus = 'connecting' | 'live' | 'offline'

/**
 * Keeps a WebSocket open to the board and:
 *  - refetches the board whenever anyone changes it (live updates),
 *  - tracks who else is viewing it (presence),
 *  - reconnects with exponential backoff if the connection drops.
 */
export function useBoardSocket(boardId: number, openCardId: number | null) {
  const qc = useQueryClient()
  const [viewers, setViewers] = useState<PresenceUser[]>([])
  const [status, setStatus] = useState<SocketStatus>('connecting')
  // A ref lets the socket handler see the currently open card without
  // reconnecting every time a card dialog opens or closes.
  const openCard = useRef(openCardId)
  useEffect(() => {
    openCard.current = openCardId
  }, [openCardId])

  useEffect(() => {
    let ws: WebSocket | null = null
    let retry = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false

    const connect = async () => {
      if (stopped) return
      setStatus('connecting')
      // Access tokens expire after 15 min; get a fresh one before reconnecting.
      if (!getAccessToken() || retry > 0) await refreshSession()
      if (stopped) return

      const url = `${API_URL.replace(/^http/, 'ws')}/v1/boards/${boardId}/ws?token=${getAccessToken()}`
      ws = new WebSocket(url)
      ws.onopen = () => {
        retry = 0
        setStatus('live')
        // Catch up on anything that happened while we were disconnected.
        void qc.invalidateQueries({ queryKey: keys.board(boardId) })
      }
      ws.onmessage = (msg) => {
        const ev = JSON.parse(msg.data as string) as RealtimeEvent
        if (ev.type === 'presence') {
          setViewers(ev.data?.users ?? [])
          return
        }
        void qc.invalidateQueries({ queryKey: keys.board(boardId) })
        void qc.invalidateQueries({ queryKey: keys.boardActivity(boardId) })
        const cardId = Number(ev.data?.card_id)
        if (cardId) void qc.invalidateQueries({ queryKey: keys.comments(cardId) })
        if (openCard.current) void qc.invalidateQueries({ queryKey: keys.card(openCard.current) })
      }
      ws.onclose = () => {
        if (stopped) return
        setStatus('offline')
        const delay = Math.min(30_000, 1000 * 2 ** retry++) // 1s, 2s, 4s ... max 30s
        timer = setTimeout(connect, delay)
      }
    }

    void connect()
    return () => {
      stopped = true
      clearTimeout(timer)
      ws?.close()
    }
  }, [boardId, qc])

  return { viewers, status }
}
