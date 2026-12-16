import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useGame } from '../store/game'

const API = import.meta.env.VITE_API_URL || ''

interface Transfer {
  from_id: string; from_name: string
  to_id: string;   to_name: string
  amount: number;  paid: boolean
}

interface Standing {
  player_id: string
  name: string
  net: number
  status: string
}

interface Pending {
  player_id: string
  name: string
  stack: number
}

export default function Settlement() {
  const { code } = useParams<{ code: string }>()
  const { leaderboard } = useGame()
  const [ready, setReady] = useState(true)
  const [transfers, setTransfers] = useState<Transfer[]>([])
  const [standings, setStandings] = useState<Standing[]>([])
  const [pending, setPending] = useState<Pending[]>([])
  const [counts, setCounts] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState('')

  const isHost = !!localStorage.getItem(`host_${code}`)

  const load = useCallback(() => {
    fetch(`${API}/api/rooms/${code}/settlement`)
      .then(r => r.json())
      .then(d => {
        setReady(d.ready !== false)
        setTransfers(d.transfers || [])
        setPending(d.pending || [])
        if (d.standings?.length) setStandings(d.standings)
      })
  }, [code])

  useEffect(() => { load() }, [load])

  async function submitCashout(pid: string) {
    const val = counts[pid]
    if (val === undefined || val === '') return
    setSubmitting(pid)
    await fetch(`${API}/api/rooms/${code}/cashout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ player_id: pid, final_stack: Math.round(+val) * 100 }),
    })
    setSubmitting('')
    load()
  }

  const sortedStandings = standings.length
    ? [...standings].sort((a, b) => b.net - a.net)
    : [...leaderboard].sort((a, b) => b.net - a.net)

  const paidCount = transfers.filter(t => t.paid).length
  const done = transfers.length > 0 && paidCount === transfers.length

  async function markPaid(idx: number, paid: boolean) {
    await fetch(`${API}/api/rooms/${code}/settlement/transfers/${idx}/paid`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paid }),
    })
    setTransfers(ts => ts.map((t, i) => i === idx ? { ...t, paid } : t))
  }

  return (
    <div className="min-h-dvh w-full bg-[#080b0f] flex flex-col lg:flex-row">

      {/* Left: standings */}
      <div className="lg:flex-1 px-6 py-10 bg-gradient-to-br from-[#0d1a12] to-[#080b0f]">
        <div className="max-w-md mx-auto lg:mx-0 lg:max-w-none">
          <p className="text-xs font-bold text-emerald-500/50 uppercase tracking-widest mb-2">Session Complete</p>
          <h1 className="text-3xl font-black text-white mb-8">Settlement</h1>

          <h2 className="text-sm font-bold text-white/40 uppercase tracking-wider mb-3">Final Standings</h2>
          <div className="space-y-2">
            {sortedStandings.map((e, i) => (
              <div key={e.player_id} className="flex items-center gap-3 bg-white/3 border border-white/5 rounded-xl px-4 py-3">
                <span className="text-base w-7 shrink-0">{['🥇','🥈','🥉'][i] || `#${i+1}`}</span>
                <span className="flex-1 font-semibold text-sm text-white">
                  {e.name}
                  {e.status === 'active' && (
                    <span className="ml-2 text-[10px] text-amber-400/70 font-bold uppercase">not cashed</span>
                  )}
                </span>
                <span className={`font-bold text-sm ${e.net > 0 ? 'text-emerald-400' : e.net < 0 ? 'text-red-400' : 'text-white/30'}`}>
                  {e.net >= 0 ? '+' : ''}₹{(e.net / 100).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: pending cashouts OR transfers */}
      <div className="lg:w-[420px] px-6 py-10 bg-[#0d1117]">
        {!ready ? (
          /* ── pending cashout collection ── */
          <>
            <div className="mb-5">
              <h2 className="text-lg font-bold text-white">Final Chip Counts</h2>
              <p className="text-white/30 text-xs mt-1">
                {pending.length} player{pending.length !== 1 ? 's' : ''} haven't cashed out. Settlement
                unlocks once every count is in.
              </p>
            </div>

            {isHost ? (
              <div className="space-y-3">
                {pending.map(p => (
                  <div key={p.player_id} className="bg-white/3 border border-white/5 rounded-xl px-4 py-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-sm text-white">{p.name}</span>
                      <span className="text-[11px] text-white/25">live ₹{(p.stack / 100).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-white/30">₹</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={counts[p.player_id] ?? ''}
                          onChange={e => setCounts(c => ({ ...c, [p.player_id]: e.target.value }))}
                          placeholder="final count"
                          className="w-full bg-white/[0.05] border border-white/10 rounded-lg pl-7 pr-3 py-2 text-white text-sm focus:outline-none focus:border-emerald-500/50 transition-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                      </div>
                      <button
                        onClick={() => submitCashout(p.player_id)}
                        disabled={!counts[p.player_id] || submitting === p.player_id}
                        className="px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 text-white text-xs font-bold transition-all"
                      >
                        {submitting === p.player_id ? '…' : 'Set'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-16 text-white/20 text-sm">
                <div className="text-3xl mb-3">⏳</div>
                Waiting for the host to enter final chip counts…
              </div>
            )}
          </>
        ) : (
          /* ── transfers ── */
          <>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-white">Who Pays Whom</h2>
              {transfers.length > 0 && (
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${done ? 'text-emerald-400 bg-emerald-400/10' : 'text-amber-400 bg-amber-400/10'}`}>
                  {paidCount}/{transfers.length} settled
                </span>
              )}
            </div>

            {transfers.length === 0 ? (
              <div className="text-center py-16 text-white/20 text-sm">
                <div className="text-4xl mb-3">🎉</div>
                Everyone broke even — no transfers needed!
              </div>
            ) : (
              <div className="space-y-2">
                {transfers.map((t, i) => (
                  <div
                    key={i}
                    className={`flex items-center gap-3 bg-white/3 border border-white/5 rounded-xl px-4 py-3.5 transition-opacity ${t.paid ? 'opacity-35' : ''}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        <span className="text-red-400/80">{t.from_name}</span>
                        <span className="text-white/25 mx-2">→</span>
                        <span className="text-emerald-400/80">{t.to_name}</span>
                      </div>
                      <div className="text-yellow-400 font-bold text-sm mt-0.5">
                        ₹{(t.amount / 100).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <button
                      onClick={() => markPaid(i, !t.paid)}
                      className={`shrink-0 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        t.paid
                          ? 'bg-white/5 text-white/30'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      {t.paid ? 'Undo' : 'Paid ✓'}
                    </button>
                  </div>
                ))}

                {done && (
                  <div className="mt-4 text-center py-4 text-emerald-400 text-sm font-semibold">
                    All settled up! 🎉
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
