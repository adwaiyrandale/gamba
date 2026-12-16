import { useEffect, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { useGame } from '../store/game'
import { connectWS } from '../ws/socket'

const API = import.meta.env.VITE_API_URL || ''

export default function Lobby() {
  const { code } = useParams<{ code: string }>()
  const [params] = useSearchParams()
  const isHost = params.get('host') === 'true'
  const navigate = useNavigate()
  const { room, players, hostToken } = useGame()

  useEffect(() => {
    if (!code) return
    // Fetch room immediately so we can show the name + player count right away
    fetch(`${API}/api/rooms/${code}`)
      .then(r => r.json())
      .then(d => {
        useGame.getState().setRoom(d.room)
        useGame.getState().setPlayers(d.players)
      })
      .catch(() => {}) // silent fail, WS will provide it
    connectWS(code)
  }, [code])

  useEffect(() => {
    if (room?.status === 'active') {
      navigate(`/room/${code}${isHost ? '?host=true' : ''}`)
    }
  }, [room?.status])

  async function startSession() {
    await fetch(`${API}/api/rooms/${code}/start`, {
      method: 'POST',
      headers: { 'X-Host-Token': hostToken || localStorage.getItem(`host_${code}`) || '' },
    })
  }

  const [copied, setCopied] = useState(false)
  const joinURL = `${window.location.origin}/room/${code}/lobby`

  function copyLink() {
    navigator.clipboard.writeText(joinURL).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div className="min-h-dvh w-full bg-[#080b0f] flex flex-col lg:flex-row">
      {/* Left / top: code + QR */}
      <div className="lg:flex-1 flex flex-col items-center justify-center px-8 py-14 bg-gradient-to-br from-[#0d1a12] to-[#080b0f]">
        <div className="text-center">
          <p className="text-xs font-bold text-emerald-500/60 uppercase tracking-widest mb-3">Room Code</p>
          <div className="text-6xl font-black tracking-[0.2em] text-emerald-400 drop-shadow-[0_0_30px_rgba(52,211,153,0.4)]">
            {code}
          </div>
          {room?.name && <p className="text-white/40 text-sm mt-2">{room.name}</p>}

          <div className="mt-6 flex gap-2 justify-center">
            <button
              onClick={copyLink}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/8 border border-white/8 text-white/50 hover:text-white text-xs font-semibold transition-all"
            >
              {copied ? '✓ Copied!' : '⎘ Copy Link'}
            </button>
          </div>

          {isHost && (
            <div className="mt-6 flex flex-col items-center">
              <div className="bg-white p-3 rounded-2xl">
                <QRCodeSVG value={joinURL} size={140} />
              </div>
              <p className="text-white/30 text-xs mt-3">Scan to join</p>
            </div>
          )}
        </div>
      </div>

      {/* Right / bottom: player list + start */}
      <div className="lg:w-[420px] flex flex-col px-6 py-10 bg-[#0d1117]">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-white">Players</h2>
          <span className="text-xs font-bold text-emerald-500 bg-emerald-500/10 px-2.5 py-1 rounded-full">
            {players.length} seated
          </span>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto min-h-0 mb-6">
          {players.length === 0 ? (
            <div className="text-center py-16 text-white/20 text-sm">
              <div className="text-3xl mb-3">⏳</div>
              Waiting for players to join…
            </div>
          ) : (
            players.map((p, i) => (
              <div
                key={p.id}
                className="flex items-center gap-3 bg-white/5 border border-white/5 rounded-xl px-4 py-3"
              >
                <div className="w-7 h-7 rounded-full bg-emerald-600/30 text-emerald-400 text-xs font-bold flex items-center justify-center">
                  {i + 1}
                </div>
                <span className="font-semibold text-sm text-white">{p.name}</span>
                <span className="ml-auto text-xs text-white/30">
                  ₹{(p.total_bought / 100).toLocaleString('en-IN')}
                </span>
              </div>
            ))
          )}
        </div>

        {isHost ? (
          <button
            onClick={startSession}
            disabled={players.length === 0}
            className="w-full py-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 disabled:cursor-not-allowed text-white font-bold tracking-wide transition-all active:scale-[0.98]"
          >
            Start Session · {players.length} player{players.length !== 1 ? 's' : ''}
          </button>
        ) : (
          <div className="text-center text-white/30 text-sm py-4">
            Waiting for host to start…
          </div>
        )}
      </div>
    </div>
  )
}
