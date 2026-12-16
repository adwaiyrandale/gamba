import { useState } from 'react'
import { useGame } from '../store/game'
import ChipTapper, { chipTotal } from '../components/ChipTapper'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'

const API = import.meta.env.VITE_API_URL || ''

interface Props {
  code: string
  hostToken: string
  open: boolean
  onClose: () => void
}

export default function LogPotSheet({ code, hostToken, open, onClose }: Props) {
  const { leaderboard } = useGame()
  const activePlayers = leaderboard.filter(e => e.status === 'active')

  const [breakdown, setBreakdown] = useState<Record<number, number>>({})
  const [split, setSplit] = useState(false)
  const [winners, setWinners] = useState<string[]>([])

  const total = chipTotal(breakdown)

  function toggle(id: string) {
    setWinners(ws => ws.includes(id) ? ws.filter(w => w !== id) : [...ws, id])
  }

  async function submit() {
    if (winners.length === 0 || total === 0) return
    // Distribute evenly; give the remainder paise to the first winner so the
    // full pot is always accounted for (no rounding loss).
    const per = Math.floor(total / winners.length)
    const remainder = total - per * winners.length
    const amounts = winners.map((_, i) => per + (i === 0 ? remainder : 0))
    await fetch(`${API}/api/rooms/${code}/pots`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Host-Token': hostToken },
      body: JSON.stringify({ winners, amounts, chip_breakdown: breakdown }),
    })
    setBreakdown({})
    setWinners([])
    setSplit(false)
    onClose()
  }

  return (
    <Sheet open={open} onOpenChange={(v: boolean) => !v && onClose()}>
      <SheetContent
        side="bottom"
        className="bg-[#0d1117] border-white/10 rounded-t-2xl px-5 pb-[env(safe-area-inset-bottom,20px)] max-h-[92dvh] overflow-y-auto"
      >
        <SheetHeader className="mb-6">
          <SheetTitle className="text-left text-white">Log Pot</SheetTitle>
        </SheetHeader>

        <ChipTapper breakdown={breakdown} onChange={setBreakdown} />

        {/* Split toggle */}
        <label className="flex items-center gap-3 mt-6 mb-5 cursor-pointer select-none">
          <div
            onClick={() => setSplit(s => !s)}
            className={`w-10 h-6 rounded-full transition-colors relative ${split ? 'bg-emerald-600' : 'bg-white/10'}`}
          >
            <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${split ? 'translate-x-4' : 'translate-x-0.5'}`} />
          </div>
          <span className="text-sm font-medium text-white/70">Split pot</span>
        </label>

        {/* Winner picker */}
        <div className="mb-6">
          <p className="text-[11px] font-bold text-white/30 uppercase tracking-widest mb-3">
            {split ? 'Select Winners' : 'Select Winner'}
          </p>
          <div className="space-y-2">
            {activePlayers.map(e => (
              <button
                key={e.player_id}
                onClick={() => split ? toggle(e.player_id) : setWinners([e.player_id])}
                className={`w-full text-left px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                  winners.includes(e.player_id)
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/8'
                }`}
              >
                {e.name}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={submit}
          disabled={winners.length === 0 || total === 0}
          className="w-full py-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 disabled:cursor-not-allowed text-white font-bold tracking-wide transition-all"
        >
          Log ₹{(total / 100).toLocaleString('en-IN')} pot
        </button>
      </SheetContent>
    </Sheet>
  )
}
