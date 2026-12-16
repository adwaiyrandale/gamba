import type { LeaderboardEntry } from '../store/game'

function fmt(paise: number) {
  return `₹${Math.abs(paise / 100).toLocaleString('en-IN')}`
}

const medals = ['🥇', '🥈', '🥉']

export default function Leaderboard({ entries, myID }: { entries: LeaderboardEntry[]; myID?: string | null }) {
  const sorted = [...entries].sort((a, b) => b.stack - a.stack)

  return (
    <div className="space-y-2">
      {sorted.map((e, i) => {
        const isMe = e.player_id === myID
        const netPos = e.net > 0
        const netNeg = e.net < 0

        return (
          <div
            key={e.player_id}
            className={`flex items-center gap-3 rounded-xl px-4 py-3 border transition-all ${
              isMe
                ? 'bg-emerald-500/8 border-emerald-500/30'
                : 'bg-white/3 border-white/5'
            }`}
          >
            {/* rank */}
            <div className="w-7 text-center shrink-0">
              {i < 3
                ? <span className="text-base">{medals[i]}</span>
                : <span className="text-xs text-white/30 font-bold">#{i + 1}</span>
              }
            </div>

            {/* name */}
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-sm text-white truncate flex items-center gap-1.5">
                {e.name}
                {isMe && (
                  <span className="text-[10px] font-bold text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded-full">you</span>
                )}
              </div>
              <div className="text-[11px] text-white/25 capitalize mt-0.5">
                {e.status.replace('_', ' ')}
              </div>
            </div>

            {/* stack + net */}
            <div className="text-right shrink-0">
              <div className="font-bold text-white text-sm">{fmt(e.stack)}</div>
              <div className={`text-[11px] font-semibold mt-0.5 ${netPos ? 'text-emerald-400' : netNeg ? 'text-red-400' : 'text-white/30'}`}>
                {e.net > 0 ? '+' : e.net < 0 ? '-' : ''}{fmt(e.net)}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
