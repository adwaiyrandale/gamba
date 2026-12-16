import { create } from 'zustand'

export interface Room {
  id: string
  code: string
  name: string
  host_token: string
  small_blind: number
  big_blind: number
  buy_in_min: number
  buy_in_max: number
  buy_in_std: number
  status: 'waiting' | 'active' | 'ended'
}

export interface Player {
  id: string
  room_code: string
  name: string
  total_bought: number
  current_stack: number
  cash_out_val: number
  net: number
  rebuy_count: number
  status: 'active' | 'cashed_out' | 'busted'
}

export interface LeaderboardEntry {
  player_id: string
  name: string
  stack: number
  net: number
  status: string
}

export interface PendingRebuy {
  id: string
  player_id: string
  player_name?: string
  amount: number
}

export type FeedKind = 'join' | 'win' | 'rebuy' | 'cashout' | 'end' | 'info'
export interface FeedEvent {
  id: string
  text: string
  kind: FeedKind
  ts: number
}

export type ConnStatus = 'connecting' | 'live' | 'reconnecting'

let feedSeq = 0

interface GameState {
  room: Room | null
  players: Player[]
  leaderboard: LeaderboardEntry[]
  pendingRebuys: PendingRebuy[]
  feed: FeedEvent[]
  lastWin: { amount: number; ts: number } | null
  conn: ConnStatus
  myPlayerID: string | null
  hostToken: string | null
  setRoom: (r: Room) => void
  setPlayers: (ps: Player[]) => void
  upsertPlayer: (p: Player) => void
  setLeaderboard: (lb: LeaderboardEntry[]) => void
  addPendingRebuy: (r: PendingRebuy) => void
  removePendingRebuy: (id: string) => void
  pushFeed: (text: string, kind: FeedKind) => void
  flagWin: (amount: number) => void
  setConn: (c: ConnStatus) => void
  setMyPlayerID: (id: string) => void
  setHostToken: (t: string) => void
  reset: () => void
}

export const useGame = create<GameState>((set) => ({
  room: null,
  players: [],
  leaderboard: [],
  pendingRebuys: [],
  feed: [],
  lastWin: null,
  conn: 'connecting',
  myPlayerID: null,
  hostToken: null,
  setRoom: (r) => set({ room: r }),
  setPlayers: (ps) => set({ players: ps }),
  upsertPlayer: (p) =>
    set((s) => ({
      players: s.players.some((x) => x.id === p.id)
        ? s.players.map((x) => (x.id === p.id ? p : x))
        : [...s.players, p],
    })),
  setLeaderboard: (lb) => set({ leaderboard: lb }),
  addPendingRebuy: (r) => set((s) => ({ pendingRebuys: [...s.pendingRebuys, r] })),
  removePendingRebuy: (id) => set((s) => ({ pendingRebuys: s.pendingRebuys.filter(r => r.id !== id) })),
  pushFeed: (text, kind) =>
    set((s) => ({
      feed: [{ id: `f${++feedSeq}`, text, kind, ts: Date.now() }, ...s.feed].slice(0, 40),
    })),
  flagWin: (amount) => set({ lastWin: { amount, ts: Date.now() } }),
  setConn: (c) => set({ conn: c }),
  setMyPlayerID: (id) => set({ myPlayerID: id }),
  setHostToken: (t) => set({ hostToken: t }),
  reset: () => set({
    room: null, players: [], leaderboard: [], pendingRebuys: [],
    feed: [], lastWin: null, conn: 'connecting', myPlayerID: null, hostToken: null,
  }),
}))
