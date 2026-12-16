import { useEffect, useRef, useState } from 'react'

interface Props {
  value: number          // paise
  className?: string
  flash?: boolean        // flash green/red on change
}

// Counts up/down to the new value and briefly flashes the direction of change.
export default function AnimatedAmount({ value, className = '', flash = true }: Props) {
  const [display, setDisplay] = useState(value)
  const [dir, setDir] = useState<'up' | 'down' | null>(null)
  const fromRef = useRef(value)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    const from = fromRef.current
    const to = value
    if (from === to) return

    if (flash) {
      setDir(to > from ? 'up' : 'down')
      const t = setTimeout(() => setDir(null), 900)
      // animate the number
      const start = performance.now()
      const dur = 600
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / dur)
        const eased = 1 - Math.pow(1 - p, 3) // easeOutCubic
        setDisplay(Math.round(from + (to - from) * eased))
        if (p < 1) rafRef.current = requestAnimationFrame(tick)
        else fromRef.current = to
      }
      rafRef.current = requestAnimationFrame(tick)
      return () => { clearTimeout(t); if (rafRef.current) cancelAnimationFrame(rafRef.current) }
    } else {
      setDisplay(to)
      fromRef.current = to
    }
  }, [value, flash])

  const flashColor = dir === 'up' ? 'text-emerald-400' : dir === 'down' ? 'text-red-400' : ''

  return (
    <span className={`tabular-nums transition-colors duration-300 ${flashColor} ${className}`}>
      ₹{(display / 100).toLocaleString('en-IN')}
    </span>
  )
}
