# Gamba

Gamba tracks in-person poker cash games. The host creates a room and shares a code or QR link. Players can follow the live table while the host logs pots and handles rebuy requests. At the end, Gamba calculates who owes whom and lets participants mark transfers as paid; it does not move money.

The Go backend uses Redis for live room state and SQLite for transactions and settlements. The React frontend receives live updates over WebSockets.

## Local development

Install Go 1.24.4 or newer, a C compiler for the backend's SQLite driver, and Node.js 22.12 or newer with npm. From the repository root, install frontend dependencies:

```sh
(cd frontend && npm ci)
```

If Redis is not already running on the host, use Docker with Compose to start **only Redis**:

```sh
docker compose up -d redis
```

`make redis` is an alternative if `docker-compose` is available as a standalone command. Bare `make` selects the Redis target; `make dev` only prints instructions.

From the repository root, start the backend in one terminal:

```sh
make backend
```

For local-only development, start the frontend in a separate terminal from the repository root:

```sh
make frontend
```

Open `http://localhost:5173`. The frontend proxies `/api` and `/ws` to the backend at `localhost:8080`. Redis defaults to `localhost:6379`.

## Host a game on the LAN

Use the same prerequisites and Redis setup as above. Run `make backend` in one terminal. In a separate terminal, from the repository root, start the frontend with LAN access instead of running `make frontend`:

```sh
cd frontend && npm run dev -- --host
```

Players on the same Wi-Fi can open the Network URL printed by the frontend dev server (for example, `http://192.168.1.10:5173`). Leave ports `8080` and `5173` free before starting.

Avoid the `start.sh` launcher: its shutdown cleanup runs `pkill -f 'vite'`, which can stop unrelated Vite dev servers on the host.

On graceful shutdown, the backend attempts to write a snapshot to `backend/data/last-state.json`. On the next start, it logs a summary of the snapshot but does not restore it into Redis.
