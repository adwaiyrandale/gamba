import { useEffect, useState } from 'react'

interface Props {
  amount: number
  ts: number
}

export default function WinCelebration({ amount, ts }: Props) {
  const [show, setShow] = useState(true)

  useEffect(() => {
    const timer = setTimeout(() => setShow(false), 3500)
    return () => clearTimeout(timer)
  }, [ts])

  if (!show) return null

  // 30 confetti pieces
  const pieces = Array.from({ length: 30 }).map((_, i) => {
    const angle = (i / 30) * Math.PI * 2
    const dist = 40 + Math.random() * 80
    const x = Math.cos(angle) * dist
    const y = Math.sin(angle) * dist
    const dur = 2 + Math.random() * 1.5
    const delay = Math.random() * 0.3
    return { x, y, dur, delay, symbol: ['🏆', '💰', '✨'][Math.floor(Math.random() * 3)] }
  })

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden">
      {/* center burst text */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50">
        <div
          className="text-4xl font-black text-yellow-300 drop-shadow-lg animate-bounce"
          style={{
            animation: 'bounce 0.8s ease-out',
          }}
        >
          +₹{(amount / 100).toLocaleString('en-IN')}
        </div>
      </div>

      {/* confetti */}
      {pieces.map((p, i) => (
        <div
          key={i}
          className="absolute top-1/2 left-1/2 text-2xl"
          style={{
            '--tx': `${p.x}px`,
            '--ty': `${p.y}px`,
            '--dur': `${p.dur}s`,
            '--delay': `${p.delay}s`,
            animation: `burst var(--dur) ease-out var(--delay) forwards`,
          } as any}
        >
          {p.symbol}
        </div>
      ))}

      <style>{`
        @keyframes burst {
          0% { transform: translate(-50%, -50%) scale(1); opacity: 1 }
          100% { transform: translate(calc(-50% + var(--tx)), calc(-50% + var(--ty))) scale(0); opacity: 0 }
        }
      `}</style>
    </div>
  )
}
