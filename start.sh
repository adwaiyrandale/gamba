#!/usr/bin/env bash
# Start the whole Gamba stack for a LAN game night.
# Run this on the "server" laptop. Everyone joins from their phones over WiFi.
#
#   - clears old logs on each startup
#   - tails backend + frontend logs live
#   - Ctrl-C triggers a clean shutdown that snapshots the last game state

cd "$(dirname "$0")" || exit 1

BACKEND_LOG=/tmp/gamba-backend.log
FRONTEND_LOG=/tmp/gamba-frontend.log
SRV_BIN=/tmp/gamba-srv

# Find this laptop's LAN IP — try Wi-Fi first, then Ethernet, then fall back
get_ip() {
  ipconfig getifaddr en0 2>/dev/null ||
  ipconfig getifaddr en1 2>/dev/null ||
  ipconfig getifaddr en2 2>/dev/null ||
  echo "localhost"
}

IP=$(get_ip)

# --- clear old logs (game state snapshot in backend/data is preserved) ---
: > "$BACKEND_LOG"
: > "$FRONTEND_LOG"

echo "╔════════════════════════════════════════════════════════════╗"
echo "║  🎰  G A M B A  Poker Tracker                              ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo
echo "▶ Starting Redis…"
redis-cli ping >/dev/null 2>&1 || redis-server --daemonize yes >/dev/null

echo "▶ Building backend…"
if ! ( cd backend && go build -o "$SRV_BIN" . ); then
  echo "✗ backend build failed — aborting"; exit 1
fi

echo "▶ Starting backend (:8080)…"
# Run the compiled binary directly so Ctrl-C (SIGINT) reaches it and its
# shutdown hook can snapshot game state.
( cd backend && exec "$SRV_BIN" ) >>"$BACKEND_LOG" 2>&1 &
BACKEND_PID=$!

echo "▶ Starting frontend (:5173)…"
( cd frontend && exec npm run dev -- --host ) >>"$FRONTEND_LOG" 2>&1 &
FRONTEND_PID=$!

cleanup() {
  echo
  echo "▶ Shutting down…"
  kill -INT "$BACKEND_PID" 2>/dev/null   # triggers state snapshot + graceful stop
  wait "$BACKEND_PID" 2>/dev/null
  kill "$FRONTEND_PID" 2>/dev/null
  pkill -P "$FRONTEND_PID" 2>/dev/null
  pkill -f 'vite' 2>/dev/null
  echo "▶ Stopped. Last game state saved to backend/data/last-state.json"
  exit 0
}
trap cleanup INT TERM

sleep 3
echo
echo "╔════════════════════════════════════════════════════════════╗"
echo "║  🎰  Gamba is LIVE                                         ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo
echo "  📱 On any phone on this WiFi, open:"
echo
echo "     http://$IP:5173"
echo
echo "  👤 Host: Create Room → share the QR code"
echo "  👥 Friends: Scan QR or enter room code"
echo
echo "  ⌨️  Ctrl-C = clean shutdown + state save"
echo
echo "────────────────────────────────────────────────────────────"
echo "  Live logs (backend + frontend)"
echo "────────────────────────────────────────────────────────────"
echo

# Tail both logs in the foreground until Ctrl-C.
tail -f "$BACKEND_LOG" "$FRONTEND_LOG"
