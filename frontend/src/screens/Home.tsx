import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useGame } from '../store/game'

const API = import.meta.env.VITE_API_URL || ''

// localStorage.setItem throws in iOS Safari Private Browsing — never let that
// abort navigation.
function safeStore(key: string, val: string) {
  try { localStorage.setItem(key, val) } catch { /* ignore */ }
}

/* ── reusable field wrapper ── */
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <label className="text-xs font-semibold text-white/50 uppercase tracking-widest">{label}</label>
        {hint && <span className="text-[10px] text-white/20">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

/* ── plain text / code input ── */
function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`
        w-full bg-white/[0.04] border border-white/[0.08]
        rounded-xl px-4 py-3 text-white text-sm
        placeholder:text-white/20
        focus:outline-none focus:border-emerald-500/50 focus:bg-white/[0.06]
        focus:ring-2 focus:ring-emerald-500/10
        transition-all duration-150
        ${props.className ?? ''}
      `}
    />
  )
}

/* ── stepper counter with ₹ ── */
function Stepper({
  value, onChange, step = 1, min = 0, presets,
}: {
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  presets?: number[]
}) {
  const dec = () => onChange(Math.max(min, value - step))
  const inc = () => onChange(value + step)

  return (
    <div className="space-y-2">
      <div className="flex items-center bg-white/[0.04] border border-white/[0.08] rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={dec}
          disabled={value <= min}
          className="px-4 py-3 text-white/40 hover:text-white hover:bg-white/[0.06] disabled:opacity-20 disabled:cursor-not-allowed transition-all text-lg font-light select-none"
        >
          −
        </button>
        <div className="flex-1 text-center">
          <span className="text-white/30 text-xs mr-0.5 font-medium">₹</span>
          <span className="text-white font-bold text-base tabular-nums">{value.toLocaleString('en-IN')}</span>
        </div>
        <button
          type="button"
          onClick={inc}
          className="px-4 py-3 text-white/40 hover:text-white hover:bg-white/[0.06] transition-all text-lg font-light select-none"
        >
          +
        </button>
      </div>
      {presets && (
        <div className="flex gap-1.5 flex-wrap">
          {presets.map(p => (
            <button
              key={p}
              type="button"
              onClick={() => onChange(p)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                value === p
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white/[0.05] text-white/35 hover:text-white/70 hover:bg-white/[0.08]'
              }`}
            >
              ₹{p}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ── six-char room code input ── */
function CodeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative">
      <input
        value={value}
        onChange={e => onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        maxLength={6}
        autoComplete="off"
        inputMode="text"
        spellCheck={false}
        placeholder="······"
        className="
          w-full bg-white/[0.04] border border-white/[0.08]
          rounded-xl px-4 py-4 text-center
          text-2xl font-black tracking-[0.5em] text-white
          placeholder:text-white/10 placeholder:tracking-[0.5em]
          focus:outline-none focus:border-emerald-500/50 focus:bg-white/[0.06]
          focus:ring-2 focus:ring-emerald-500/10
          transition-all duration-150
        "
      />
      {/* progress dots */}
      <div className="flex gap-1.5 justify-center mt-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className={`w-1.5 h-1.5 rounded-full transition-all duration-150 ${
              i < value.length ? 'bg-emerald-500' : 'bg-white/10'
            }`}
          />
        ))}
      </div>
    </div>
  )
}

export default function Home() {
  const navigate = useNavigate()
  const { setHostToken, setMyPlayerID } = useGame()
  const [tab, setTab] = useState<'join' | 'host'>('join')
  const [joinCode, setJoinCode] = useState('')
  const [joinName, setJoinName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    name: '',
    small_blind: 1,
    big_blind: 2,
    buy_in_min: 100,
    buy_in_max: 0,
    buy_in_std: 500,
  })

  async function createRoom() {
    setLoading(true); setError('')
    try {
      const body = {
        ...form,
        small_blind: form.small_blind * 100,
        big_blind:   form.big_blind   * 100,
        buy_in_min:  form.buy_in_min  * 100,
        buy_in_max:  form.buy_in_max  * 100,
        buy_in_std:  form.buy_in_std  * 100,
      }
      const res = await fetch(`${API}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) { setError('Failed to create room. Try again.'); return }
      const data = await res.json()
      setHostToken(data.host_token)
      safeStore(`host_${data.room_code}`, data.host_token)

      // auto-join host as first player
      const joinRes = await fetch(`${API}/api/rooms/${data.room_code}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.name || 'Host' }),
      })
      if (joinRes.ok) {
        const joinData = await joinRes.json()
        safeStore(`player_${data.room_code}`, joinData.player_id)
        setMyPlayerID(joinData.player_id)
      }

      navigate(`/room/${data.room_code}/lobby?host=true`)
    } catch {
      setError("Couldn't reach the server. Check you're on the same WiFi.")
    } finally {
      setLoading(false)
    }
  }

  async function joinRoom() {
    setLoading(true); setError('')
    try {
      const code = joinCode.trim().toUpperCase()
      const res = await fetch(`${API}/api/rooms/${code}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: joinName }),
      })
      if (!res.ok) { setError('Room not found or already ended.'); return }
      const data = await res.json()
      safeStore(`player_${code}`, data.player_id)
      setMyPlayerID(data.player_id)
      navigate(`/room/${code}/lobby`)
    } catch {
      setError("Couldn't reach the server. Check you're on the same WiFi.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh w-full bg-[#080b0f] flex flex-col lg:flex-row">

      {/* ── left: branding ── */}
      <div className="lg:flex-1 flex flex-col items-center justify-center px-8 py-16 lg:py-0 bg-gradient-to-br from-[#0d1a12] to-[#080b0f]">
        <div className="text-center">
          <div className="text-7xl mb-4 select-none drop-shadow-[0_0_40px_rgba(52,211,153,0.3)]">♠</div>
          <h1 className="text-5xl font-black tracking-tight text-white">Gamba</h1>
          <p className="text-emerald-400/60 mt-2 text-sm font-medium tracking-wide">Live poker chip tracker</p>
          <div className="mt-10 flex gap-8 justify-center">
            {[['No accounts', '🚫'], ['Real ₹ math', '💰'], ['Live updates', '⚡']].map(([label, icon]) => (
              <div key={label} className="text-center">
                <div className="text-xl mb-1.5">{icon}</div>
                <div className="text-white/25 text-[11px] font-medium">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── right: form panel ── */}
      <div className="lg:w-[480px] flex items-center justify-center px-6 py-12 lg:py-0 bg-[#0d1117] border-l border-white/[0.04]">
        <div className="w-full max-w-sm">

          {/* tab switcher */}
          <div className="flex bg-white/[0.04] border border-white/[0.06] rounded-2xl p-1 mb-8 gap-1">
            {(['join', 'host'] as const).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  tab === t
                    ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-900/40'
                    : 'text-white/35 hover:text-white/60'
                }`}
              >
                {t === 'join' ? 'Join Game' : 'Host Game'}
              </button>
            ))}
          </div>

          {/* ── join form ── */}
          {error && (
            <div className="mb-4 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm">
              {error}
            </div>
          )}

          {tab === 'join' && (
            <div className="space-y-5">
              <Field label="Your Name">
                <TextInput
                  value={joinName}
                  onChange={e => setJoinName(e.target.value)}
                  placeholder="What do they call you?"
                  autoComplete="off"
                />
              </Field>

              <Field label="Room Code" hint="6 characters">
                <CodeInput value={joinCode} onChange={setJoinCode} />
              </Field>

              <button
                onClick={joinRoom}
                disabled={joinCode.length < 6 || !joinName.trim() || loading}
                className="w-full mt-1 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-25 disabled:cursor-not-allowed text-white font-bold text-sm tracking-wide transition-all active:scale-[0.98] shadow-lg shadow-emerald-900/30"
              >
                {loading ? 'Joining…' : 'Join Game →'}
              </button>
            </div>
          )}

          {/* ── host form ── */}
          {tab === 'host' && (
            <div className="space-y-5">
              <Field label="Room Name">
                <TextInput
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Friday Night Poker"
                />
              </Field>

              {/* blinds */}
              <Field label="Small Blind">
                <Stepper
                  value={form.small_blind}
                  onChange={v => setForm(f => ({ ...f, small_blind: v }))}
                  step={1}
                  min={1}
                  presets={[1, 2, 5, 10, 25]}
                />
              </Field>
              <Field label="Big Blind">
                <Stepper
                  value={form.big_blind}
                  onChange={v => setForm(f => ({ ...f, big_blind: v }))}
                  step={1}
                  min={1}
                  presets={[2, 5, 10, 25, 50]}
                />
              </Field>

              {/* buy-ins */}
              <Field label="Min Buy-in" hint="0 = no minimum">
                <Stepper
                  value={form.buy_in_min}
                  onChange={v => setForm(f => ({ ...f, buy_in_min: v }))}
                  step={50}
                  presets={[0, 100, 200, 500]}
                />
              </Field>
              <Field label="Standard Stack">
                <Stepper
                  value={form.buy_in_std}
                  onChange={v => setForm(f => ({ ...f, buy_in_std: v }))}
                  step={100}
                  min={100}
                  presets={[200, 500, 1000, 2000]}
                />
              </Field>

              <button
                onClick={createRoom}
                disabled={!form.name.trim() || loading}
                className="w-full mt-1 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-25 disabled:cursor-not-allowed text-white font-bold text-sm tracking-wide transition-all active:scale-[0.98] shadow-lg shadow-emerald-900/30"
              >
                {loading ? 'Creating…' : 'Create Room →'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
