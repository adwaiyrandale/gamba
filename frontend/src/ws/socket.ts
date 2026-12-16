import { useGame, type Player } from '../store/game'

const WS_BASE = import.meta.env.VITE_WS_URL ||
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`

let socket: WebSocket | null = null
let reconnectTimer: ReturnType<typeof setTimeout> | null = null
let currentCode = ''
let visibilityListenerAdded = false

export function connectWS(roomCode: string) {
  if (socket && socket.readyState === WebSocket.OPEN && currentCode === roomCode) return
  currentCode = roomCode
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
  socket?.close()
  useGame.getState().setConn('connecting')
  openSocket()
}

export function disconnectWS() {
  currentCode = ''
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
  socket?.close()
  socket = null
}

function openSocket() {
  if (!currentCode) return
  socket = new WebSocket(`${WS_BASE}/ws/${currentCode}`)

  socket.onopen = () => useGame.getState().setConn('live')
  socket.onmessage = (e) => handleMessage(JSON.parse(e.data))

  socket.onclose = () => {
    if (!currentCode) return
    useGame.getState().setConn('reconnecting')
    reconnectTimer = setTimeout(openSocket, 2000)
  }

  if (!visibilityListenerAdded) {
    visibilityListenerAdded = true
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && socket?.readyState !== WebSocket.OPEN) {
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
        openSocket()
      }
    })
  }
}

function playersToLeaderboard(players: Player[]) {
  return players.map(p => ({
    player_id: p.id,
    name:      p.name,
    stack:     p.current_stack,
    net:       p.net,
    status:    p.status,
  }))
}

function nameFor(id: string): string {
  const s = useGame.getState()
  return s.players.find(p => p.id === id)?.name
    || s.leaderboard.find(e => e.player_id === id)?.name
    || 'Someone'
}

const r2 = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

function handleMessage(msg: { type: string; payload?: unknown }) {
  const store = useGame.getState()

  switch (msg.type) {
    case 'room_state_full': {
      const p = msg.payload as { room: Parameters<typeof store.setRoom>[0]; players: Player[] }
      store.setRoom(p.room)
      store.setPlayers(p.players)
      store.setLeaderboard(playersToLeaderboard(p.players))
      break
    }
    case 'player_joined': {
      const player = msg.payload as Player
      const known = store.players.some(p => p.id === player.id)
      store.upsertPlayer(player)
      if (!known) store.pushFeed(`${player.name} joined the table`, 'join')
      break
    }
    case 'stack_updated':
    case 'rebuy_approved': {
      const player = msg.payload as Player
      const prev = store.players.find(p => p.id === player.id)
      store.upsertPlayer(player)
      if (msg.type === 'rebuy_approved') {
        store.pushFeed(`${player.name} topped up`, 'rebuy')
        const rebuy = msg.payload as { id?: string }
        if (rebuy.id) store.removePendingRebuy(rebuy.id)
      } else if (player.status === 'cashed_out' && prev?.status !== 'cashed_out') {
        const verb = player.net >= 0 ? 'up' : 'down'
        store.pushFeed(`${player.name} cashed out ${verb} ${r2(Math.abs(player.net))}`, 'cashout')
      }
      break
    }
    case 'leaderboard':
      store.setLeaderboard(msg.payload as Parameters<typeof store.setLeaderboard>[0])
      break
    case 'pot_logged': {
      const p = msg.payload as { winners: string[]; amounts: number[] }
      const me = store.myPlayerID
      ;(p.winners || []).forEach((wid, i) => {
        const amt = p.amounts?.[i] ?? 0
        store.pushFeed(`${nameFor(wid)} won ${r2(amt)}`, 'win')
        if (me && wid === me) store.flagWin(amt)
      })
      break
    }
    case 'rebuy_requested': {
      const req = msg.payload as { id: string; player_id: string; amount: number }
      const player = store.players.find(p => p.id === req.player_id)
      store.addPendingRebuy({ ...req, player_name: player?.name })
      break
    }
    case 'rebuy_denied': {
      const d = msg.payload as { rebuy_id: string; player_id: string }
      store.removePendingRebuy(d.rebuy_id)
      if (store.myPlayerID && d.player_id === store.myPlayerID) {
        store.pushFeed('Your re-buy was declined', 'info')
      }
      break
    }
    case 'session_ended':
      store.setRoom({ ...store.room!, status: 'ended' })
      store.pushFeed('Session ended — settling up', 'end')
      break
  }
}

export function sendWS(msg: object) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg))
}
