import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useGame } from '../store/game'
import { connectWS } from '../ws/socket'
import Leaderboard from '../components/Leaderboard'
import LogPotSheet from './LogPotSheet'

const API = import.meta.env.VITE_API_URL || ''

export default function HostTable() {
  const { code } = useParams<{ code: string }>()
  const navigate = useNavigate()
  const { room, leaderboard, hostToken, pendingRebuys, players } = useGame()
  const [showLogPot, setShowLogPot] = useState(false)

  const token = hostToken || localStorage.getItem(`host_${code}`) || ''
  const totalChips = leaderboard.reduce((s, e) => s + e.stack, 0)

  useEffect(() => {
    if (!code) return
    connectWS(code)
  }, [code])

  useEffect(() => {
    if (room?.status === 'ended') navigate(`/room/${code}/settle`)
  }, [room?.status])

  async function endSession() {
    if (!confirm('End session and go to settlement?')) return
    await fetch(`${API}/api/rooms/${code}/end`, {
      method: 'POST',
      headers: { 'X-Host-Token': token },
    })
  }

  async function decideRebuy(rebuyId: string, action: 'approve' | 'deny') {
    await fetch(`${API}/api/rooms/${code}/rebuys/${rebuyId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Host-Token': token },
      body: JSON.stringify({ action }),
    })
  }

  return (
    <div className="min-h-dvh w-full bg-[#080b0f] flex flex-col lg:flex-row">

      {/* Sidebar */}
      <div className="lg:w-72 flex flex-col px-6 py-10 bg-gradient-to-b from-[#0d1a12] to-[#080b0f] lg:min-h-dvh">
        <div className="flex-1">
          <p className="text-xs font-bold text-emerald-500/50 uppercase tracking-widest mb-1">Hosting</p>
          <h1 className="text-2xl font-black text-white truncate">{room?.name || 'Game'}</h1>
          <p className="text-emerald-400 font-mono font-bold tracking-widest text-lg mt-1">{code}</p>

          <div className="mt-8 space-y-3">
            <div className="bg-white/5 rounded-xl px-4 py-3">
              <p className="text-[11px] text-white/30 uppercase tracking-wider">Chips in play</p>
              <p className="text-white font-bold text-lg">₹{(totalChips / 100).toLocaleString('en-IN')}</p>
            </div>
            <div className="bg-white/5 rounded-xl px-4 py-3">
              <p className="text-[11px] text-white/30 uppercase tracking-wider">Players</p>
              <p className="text-white font-bold text-lg">{leaderboard.length}</p>
            </div>
          </div>

          {/* Rebuy alerts — sidebar on desktop */}
          {pendingRebuys.length > 0 && (
            <div className="mt-6 space-y-2">
              <p className="text-[11px] text-amber-400/70 uppercase tracking-wider font-bold">
                Re-buy Requests ({pendingRebuys.length})
              </p>
              {pendingRebuys.map(r => {
                const playerName = r.player_name || players.find(p => p.id === r.player_id)?.name || 'Player'
                return (
                  <div key={r.id} className="bg-amber-500/8 border border-amber-500/20 rounded-xl p-3">
                    <p className="text-white font-semibold text-sm">{playerName}</p>
                    <p className="text-amber-400 text-xs font-bold mb-2.5">₹{(r.amount / 100).toLocaleString('en-IN')}</p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => decideRebuy(r.id, 'approve')}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => decideRebuy(r.id, 'deny')}
                        className="flex-1 py-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 text-white/50 hover:text-red-400 text-xs font-bold transition-all"
                      >
                        Deny
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Desktop actions */}
        <div className="hidden lg:flex flex-col gap-3 mt-8">
          <button
            onClick={() => setShowLogPot(true)}
            className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold tracking-wide transition-all active:scale-[0.98]"
          >
            + Log Pot
          </button>
          <button
            onClick={endSession}
            className="w-full py-3 rounded-xl bg-white/5 hover:bg-red-500/10 text-white/40 hover:text-red-400 font-semibold text-sm transition-all border border-white/5 hover:border-red-500/20"
          >
            End Session
          </button>
        </div>
      </div>

      {/* Leaderboard */}
      <div className="flex-1 flex flex-col px-6 py-10 bg-[#0d1117] pb-28 lg:pb-10">
        <h2 className="text-lg font-bold text-white mb-5">Leaderboard</h2>
        <Leaderboard entries={leaderboard} />
      </div>

      {/* Mobile bottom bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-[#0d1117]/95 backdrop-blur border-t border-white/5">
        {pendingRebuys.length > 0 && (
          <div className="flex gap-2 px-4 pt-3">
            {pendingRebuys.map(r => {
              const playerName = r.player_name || players.find(p => p.id === r.player_id)?.name || 'Player'
              return (
                <div key={r.id} className="flex-1 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-xs font-semibold truncate">{playerName}</p>
                    <p className="text-amber-400 text-[11px] font-bold">₹{(r.amount / 100).toLocaleString('en-IN')}</p>
                  </div>
                  <button onClick={() => decideRebuy(r.id, 'approve')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold">✓</button>
                  <button onClick={() => decideRebuy(r.id, 'deny')} className="px-2.5 py-1 rounded-lg bg-white/5 text-white/40 text-[11px] font-bold">✗</button>
                </div>
              )
            })}
          </div>
        )}
        <div className="flex gap-3 px-4 pt-3 pb-[env(safe-area-inset-bottom,12px)]">
          <button
            onClick={endSession}
            className="py-3 px-5 rounded-xl bg-white/5 text-white/40 font-semibold text-sm border border-white/5"
          >End</button>
          <button
            onClick={() => setShowLogPot(true)}
            className="flex-1 py-3 rounded-xl bg-emerald-600 text-white font-bold tracking-wide"
          >+ Log Pot</button>
        </div>
      </div>

      <LogPotSheet
        code={code!}
        hostToken={token}
        open={showLogPot}
        onClose={() => setShowLogPot(false)}
      />
    </div>
  )
}
