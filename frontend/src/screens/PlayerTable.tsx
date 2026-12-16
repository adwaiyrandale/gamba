import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useGame } from '../store/game'
import { connectWS } from '../ws/socket'
import Leaderboard from '../components/Leaderboard'
import ActivityFeed from '../components/ActivityFeed'
import WinCelebration from '../components/WinCelebration'
import AnimatedAmount from '../components/AnimatedAmount'

const API = import.meta.env.VITE_API_URL || ''

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-sm bg-[#0d1117] border border-white/10 rounded-t-2xl sm:rounded-2xl px-6 pt-6 pb-[env(safe-area-inset-bottom,24px)] sm:pb-6 shadow-2xl">
        <h3 className="text-white font-bold text-base mb-5">{title}</h3>
        {children}
      </div>
    </div>
  )
}

export default function PlayerTable() {
  const { code } = useParams<{ code: string }>()
  const navigate = useNavigate()
  const { room, leaderboard, myPlayerID, setMyPlayerID, feed, lastWin, conn } = useGame()

  const [rebuyOpen, setRebuyOpen] = useState(false)
  const [cashOutOpen, setCashOutOpen] = useState(false)
  const [rebuyAmount, setRebuyAmount] = useState('')
  const [cashStack, setCashStack] = useState('')
  const [submitting, setSubmitting] = useState('')

  const pid = myPlayerID || localStorage.getItem(`player_${code}`) || ''

  useEffect(() => {
    if (!myPlayerID && pid) setMyPlayerID(pid)
  }, [pid])

  useEffect(() => {
    if (!code) return
    connectWS(code)
  }, [code])

  useEffect(() => {
    if (room?.status === 'ended') navigate(`/room/${code}/settle`)
  }, [room?.status])

  const me = leaderboard.find(e => e.player_id === myPlayerID)
  const isCashedOut = me?.status === 'cashed_out'
  const isConnected = conn === 'live'

  async function submitCashout(pid: string) {
    const val = cashStack
    if (val === undefined || val === '') return
    setSubmitting(pid)
    await fetch(`${API}/api/rooms/${code}/cashout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ player_id: pid, final_stack: Math.round(+val) * 100 }),
    })
    setSubmitting('')
  }

  async function requestRebuy() {
    setSubmitting('rebuy')
    const amount = rebuyAmount ? Math.round(+rebuyAmount) * 100 : 0
    await fetch(`${API}/api/rooms/${code}/rebuys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ player_id: pid, amount }),
    })
    setSubmitting('')
    setRebuyOpen(false)
    setRebuyAmount('')
  }

  return (
    <div className="min-h-dvh w-full bg-[#080b0f] flex flex-col lg:flex-row">

      {/* ── stack hero + activity ── */}
      <div className="lg:w-96 flex flex-col px-6 py-10 bg-gradient-to-b from-[#0d1a12] to-[#080b0f] lg:min-h-dvh gap-8">

        {/* stack */}
        <div className="text-center">
          <div className="flex items-center justify-center gap-2 mb-3">
            <p className="text-xs font-bold text-emerald-500/50 uppercase tracking-widest">Your Stack</p>
            <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[11px] font-bold ${
              isConnected ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              {conn === 'connecting' ? 'connecting…' : conn === 'reconnecting' ? 'reconnecting…' : 'live'}
            </div>
          </div>
          <div className={`text-5xl font-black tabular-nums ${isCashedOut ? 'text-white/30 line-through' : 'text-white'}`}>
            {me ? <AnimatedAmount value={me.stack} flash={!isCashedOut} /> : '—'}
          </div>
          {me && (
            <div className={`text-2xl font-bold mt-2 ${me.net > 0 ? 'text-emerald-400' : me.net < 0 ? 'text-red-400' : 'text-white/30'}`}>
              {me.net >= 0 ? '+' : ''}₹{(me.net / 100).toLocaleString('en-IN')}
            </div>
          )}
          {isCashedOut && (
            <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 text-white/30 text-xs font-semibold">
              ✓ Cashed out
            </div>
          )}

          {/* actions */}
          {!isCashedOut && (
            <div className="mt-8 hidden lg:flex flex-col gap-2">
              <button
                onClick={() => setRebuyOpen(true)}
                className="w-full py-2.5 rounded-lg bg-white/8 hover:bg-white/12 text-white/70 hover:text-white font-semibold text-sm transition-all"
              >
                Re-buy
              </button>
              <button
                onClick={() => setCashOutOpen(true)}
                className="w-full py-2.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 font-semibold text-sm transition-all border border-red-500/20"
              >
                Cash Out
              </button>
            </div>
          )}
        </div>

        {/* activity feed */}
        <div className="flex-1 min-h-0 flex flex-col">
          <h3 className="text-xs font-bold text-white/40 uppercase tracking-wider mb-3">Table Activity</h3>
          <div className="flex-1 overflow-y-auto min-h-0">
            <ActivityFeed events={feed} />
          </div>
        </div>
      </div>

      {/* ── leaderboard ── */}
      <div className="flex-1 flex flex-col px-6 py-10 bg-[#0d1117] pb-40 lg:pb-10">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-white">Leaderboard</h2>
          <span className="text-xs text-white/30 font-mono">{code}</span>
        </div>
        <Leaderboard entries={leaderboard} myID={myPlayerID} />
      </div>

      {/* ── mobile bottom bar ── */}
      {!isCashedOut && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 flex gap-3 px-4 pt-3 pb-[env(safe-area-inset-bottom,12px)] bg-[#0d1117]/95 backdrop-blur border-t border-white/5">
          <button
            onClick={() => setRebuyOpen(true)}
            className="flex-1 py-3 rounded-lg bg-white/8 text-white/70 font-semibold text-sm"
          >
            Re-buy
          </button>
          <button
            onClick={() => setCashOutOpen(true)}
            className="flex-1 py-3 rounded-lg bg-red-500/10 text-red-400 font-semibold text-sm border border-red-500/20"
          >
            Cash Out
          </button>
        </div>
      )}

      {/* ── rebuy modal ── */}
      {rebuyOpen && (
        <Modal title="Request Re-buy" onClose={() => setRebuyOpen(false)}>
          <div className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-white/40 uppercase tracking-widest block mb-2">
                Amount (blank = standard stack)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-white/30">₹</span>
                <input
                  type="number"
                  value={rebuyAmount}
                  onChange={e => setRebuyAmount(e.target.value)}
                  placeholder={room?.buy_in_std ? `${room.buy_in_std / 100}` : 'Standard'}
                  className="w-full bg-white/[0.05] border border-white/10 rounded-lg pl-7 pr-3 py-2 text-white text-sm focus:outline-none focus:border-emerald-500/50 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setRebuyOpen(false)} className="flex-1 py-3 rounded-lg bg-white/5 text-white/40 font-semibold text-sm">
                Cancel
              </button>
              <button
                onClick={requestRebuy}
                disabled={submitting === 'rebuy'}
                className="flex-1 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 text-white font-bold text-sm transition-all"
              >
                {submitting === 'rebuy' ? '…' : 'Request'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── cashout modal ── */}
      {cashOutOpen && (
        <Modal title="Cash Out" onClose={() => setCashOutOpen(false)}>
          <div className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-white/40 uppercase tracking-widest block mb-2">
                Your final chip count
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-white/30">₹</span>
                <input
                  type="number"
                  value={cashStack}
                  onChange={e => setCashStack(e.target.value)}
                  placeholder="0"
                  autoFocus
                  className="w-full bg-white/[0.05] border border-white/10 rounded-lg pl-7 pr-3 py-2 text-white text-sm focus:outline-none focus:border-emerald-500/50 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setCashOutOpen(false)} className="flex-1 py-3 rounded-lg bg-white/5 text-white/40 font-semibold text-sm">
                Cancel
              </button>
              <button
                onClick={() => submitCashout(pid)}
                disabled={!cashStack || submitting === pid}
                className="flex-1 py-3 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-30 text-white font-bold text-sm transition-all"
              >
                {submitting === pid ? '…' : 'Confirm'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── win celebration ── */}
      {lastWin && <WinCelebration amount={lastWin.amount} ts={lastWin.ts} />}
    </div>
  )
}
