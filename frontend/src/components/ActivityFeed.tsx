import { type FeedEvent } from '../store/game'

interface Props {
  events: FeedEvent[]
}

const icons: Record<string, string> = {
  join: '📍',
  win: '🏆',
  rebuy: '💰',
  cashout: '💵',
  end: '🎰',
  info: 'ℹ️',
}

const colors: Record<string, string> = {
  join: 'text-emerald-400',
  win: 'text-yellow-400',
  rebuy: 'text-blue-400',
  cashout: 'text-white',
  end: 'text-purple-400',
  info: 'text-white/50',
}

export default function ActivityFeed({ events }: Props) {
  return (
    <div className="space-y-1.5">
      {events.length === 0 ? (
        <p className="text-white/20 text-xs py-3 text-center">Waiting for action…</p>
      ) : (
        events.map(e => (
          <div
            key={e.id}
            className={`flex items-start gap-2.5 px-3 py-2 rounded-lg bg-white/3 border border-white/5 text-xs ${colors[e.kind] || 'text-white'}`}
          >
            <span className="text-sm flex-shrink-0 mt-0.5">{icons[e.kind] || '•'}</span>
            <span className="flex-1 min-w-0">{e.text}</span>
            <span className="text-white/25 flex-shrink-0 font-mono text-[10px]">
              {formatTime(e.ts)}
            </span>
          </div>
        ))
      )}
    </div>
  )
}

function formatTime(ts: number): string {
  const now = Date.now()
  const sec = Math.round((now - ts) / 1000)
  if (sec < 60) return `${sec}s`
  const min = Math.round(sec / 60)
  return `${min}m`
}
