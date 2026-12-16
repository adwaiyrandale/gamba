import { useRef } from 'react'

const CHIPS = [
  { denom: 100,   label: '₹1',   bg: 'bg-[#8b949e]' },
  { denom: 500,   label: '₹5',   bg: 'bg-[#3fb950]' },
  { denom: 1000,  label: '₹10',  bg: 'bg-[#58a6ff]' },
  { denom: 2500,  label: '₹25',  bg: 'bg-[#d29922]' },
  { denom: 5000,  label: '₹50',  bg: 'bg-[#f0883e]' },
  { denom: 10000, label: '₹100', bg: 'bg-[#f85149]' },
]

interface Props {
  breakdown: Record<number, number>
  onChange: (b: Record<number, number>) => void
}

export default function ChipTapper({ breakdown, onChange }: Props) {
  const holdTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({})

  function add(denom: number) {
    onChange({ ...breakdown, [denom]: (breakdown[denom] || 0) + 1 })
  }
  function remove(denom: number) {
    const count = (breakdown[denom] || 0) - 1
    const next = { ...breakdown }
    if (count <= 0) delete next[denom]
    else next[denom] = count
    onChange(next)
  }

  function onTouchStart(denom: number) {
    holdTimers.current[denom] = setTimeout(() => {
      remove(denom)
      delete holdTimers.current[denom]
    }, 500)
  }
  function onTouchEnd(denom: number) {
    if (holdTimers.current[denom]) {
      clearTimeout(holdTimers.current[denom])
      delete holdTimers.current[denom]
    }
  }

  const total = Object.entries(breakdown).reduce((s, [d, c]) => s + Number(d) * c, 0)

  return (
    <div>
      <div className="grid grid-cols-3 gap-3 mb-5">
        {CHIPS.map(({ denom, label, bg }) => (
          <button
            key={denom}
            onClick={() => add(denom)}
            onContextMenu={e => { e.preventDefault(); remove(denom) }}
            onTouchStart={() => onTouchStart(denom)}
            onTouchEnd={() => onTouchEnd(denom)}
            onTouchMove={() => onTouchEnd(denom)}
            className={`${bg} relative h-14 rounded-full text-black font-bold text-sm active:scale-90 transition-transform select-none touch-manipulation`}
          >
            {label}
            {(breakdown[denom] || 0) > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-white text-black text-[10px] font-black rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 shadow">
                {breakdown[denom]}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="text-center">
        <div className="text-4xl font-extrabold tracking-tight text-white">
          ₹{(total / 100).toLocaleString('en-IN')}
        </div>
        <p className="text-xs text-white/25 mt-1.5">Tap to add · Hold to remove</p>
      </div>
    </div>
  )
}

export function chipTotal(breakdown: Record<number, number>) {
  return Object.entries(breakdown).reduce((s, [d, c]) => s + Number(d) * c, 0)
}
