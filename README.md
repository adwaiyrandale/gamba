# Gamba

Gamba tracks in-person poker cash games. The host creates a room and shares a code or QR link. Players can follow the live table while the host logs pots and handles rebuy requests. At the end, Gamba calculates who owes whom and lets participants mark transfers as paid; it does not move money.

The Go backend uses Redis for live room state and SQLite for transactions and settlements. The React frontend receives live updates over WebSockets.

## Local development

Install Go 1.24.4 or newer, a C compiler for the backend's SQLite driver, and Node.js 22.12 or newer with npm. From the repository root, install frontend dependencies:

```sh
(cd frontend && npm ci)
```

For the Docker route, use Docker with Compose to start **only Redis**, then run the backend and frontend in separate terminals:

```sh
docker compose up -d redis
make backend
make frontend
```

`make redis` is an alternative to the first command if `docker-compose` is available as a standalone command. Bare `make` selects the Redis target; `make dev` only prints instructions.

Open `http://localhost:5173`. The frontend proxies `/api` and `/ws` to the backend at `localhost:8080`. Redis defaults to `localhost:6379`.

## Host a game on the LAN

On the host Mac, install the same Go and Node prerequisites, install the frontend dependencies as above, and make `redis-cli` and `redis-server` available locally. Instead of the separate startup commands, run:

```sh
./start.sh
```

The script checks for a running Redis and starts a local Redis if needed, builds the backend, and starts the frontend with LAN access. Players on the same Wi-Fi can open the address it prints. Leave ports `8080` and `5173` free before starting.

Press Ctrl-C for a graceful backend shutdown. It attempts to write a snapshot to `backend/data/last-state.json`. On the next start, the backend logs a summary of the snapshot but does not restore it into Redis.
