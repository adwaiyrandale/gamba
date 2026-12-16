package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/adwaiy/gamba/api"
	"github.com/adwaiy/gamba/config"
	"github.com/adwaiy/gamba/middleware"
	"github.com/adwaiy/gamba/store"
	"github.com/adwaiy/gamba/ws"
	"github.com/gorilla/mux"
)

func main() {
	cfg := config.Load()
	setupLogging(cfg.LogLevel)

	redis, err := store.NewRedis(cfg.RedisURL)
	if err != nil {
		slog.Error("redis connect failed", "err", err)
		os.Exit(1)
	}

	sqlite, err := store.NewSQLite(cfg.SQLitePath)
	if err != nil {
		slog.Error("sqlite open failed", "err", err)
		os.Exit(1)
	}

	// Report any state preserved from the previous run.
	if prev, _ := store.LoadSnapshot(cfg.SnapshotPath); prev != nil && len(prev.Rooms) > 0 {
		slog.Info("recovered previous state snapshot",
			"saved_at", prev.SavedAt.Format(time.RFC3339),
			"rooms", len(prev.Rooms))
		for _, r := range prev.Rooms {
			slog.Info("  prior room",
				"code", r.Room.Code, "name", r.Room.Name,
				"status", r.Room.Status, "players", len(r.Players))
		}
	}

	hub := ws.NewHub()

	roomH := api.NewRoomHandler(redis, sqlite, hub)
	potH := api.NewPotHandler(redis, sqlite, hub, roomH)
	rebuyH := api.NewRebuyHandler(redis, sqlite, hub, roomH)
	cashoutH := api.NewCashoutHandler(redis, sqlite, hub, roomH)
	settleH := api.NewSettlementHandler(redis, sqlite, roomH)
	wsH := api.NewWSHandler(hub, roomH)

	r := mux.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.CORS(cfg.FrontendURL))

	r.HandleFunc("/api/health", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"ok":true}`))
	}).Methods(http.MethodGet)

	r.HandleFunc("/api/rooms", roomH.Create).Methods(http.MethodPost, http.MethodOptions)
	r.HandleFunc("/api/rooms/{code}", roomH.Get).Methods(http.MethodGet, http.MethodOptions)
	r.HandleFunc("/api/rooms/{code}/join", roomH.Join).Methods(http.MethodPost, http.MethodOptions)
	r.HandleFunc("/api/rooms/{code}/start", roomH.Start).Methods(http.MethodPost, http.MethodOptions)
	r.HandleFunc("/api/rooms/{code}/end", roomH.End).Methods(http.MethodPost, http.MethodOptions)

	r.HandleFunc("/api/rooms/{code}/pots", potH.LogPot).Methods(http.MethodPost, http.MethodOptions)

	r.HandleFunc("/api/rooms/{code}/rebuys", rebuyH.Request).Methods(http.MethodPost, http.MethodOptions)
	r.HandleFunc("/api/rooms/{code}/rebuys/{id}", rebuyH.Decide).Methods(http.MethodPatch, http.MethodOptions)

	r.HandleFunc("/api/rooms/{code}/cashout", cashoutH.Cashout).Methods(http.MethodPost, http.MethodOptions)

	r.HandleFunc("/api/rooms/{code}/settlement", settleH.Get).Methods(http.MethodGet, http.MethodOptions)
	r.HandleFunc("/api/rooms/{code}/settlement/transfers/{idx}/paid", settleH.MarkPaid).Methods(http.MethodPatch, http.MethodOptions)
	r.HandleFunc("/api/rooms/{code}/history", settleH.History).Methods(http.MethodGet, http.MethodOptions)

	r.HandleFunc("/ws/{code}", wsH.ServeWS)

	srv := &http.Server{Addr: ":" + cfg.Port, Handler: r}

	// Start serving in the background so main can wait on shutdown signals.
	go func() {
		slog.Info("gamba backend listening", "addr", srv.Addr)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("server error", "err", err)
			os.Exit(1)
		}
	}()

	// Block until SIGINT/SIGTERM.
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	sig := <-stop
	slog.Info("shutdown signal received", "signal", sig.String())

	shutdown(srv, redis, cfg.SnapshotPath)
}

// shutdown saves the last game state and gracefully stops the server.
func shutdown(srv *http.Server, redis *store.RedisStore, snapshotPath string) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// Snapshot live state before we lose it.
	if snap, err := redis.Snapshot(ctx); err != nil {
		slog.Error("state snapshot failed", "err", err)
	} else if err := store.WriteSnapshot(snapshotPath, snap); err != nil {
		slog.Error("state snapshot write failed", "err", err)
	} else {
		slog.Info("state snapshot saved", "path", snapshotPath, "rooms", len(snap.Rooms))
	}

	if err := srv.Shutdown(ctx); err != nil {
		slog.Error("graceful shutdown failed", "err", err)
	}
	slog.Info("backend stopped cleanly")
}

func setupLogging(level string) {
	var lvl slog.Level
	switch level {
	case "debug":
		lvl = slog.LevelDebug
	case "warn":
		lvl = slog.LevelWarn
	case "error":
		lvl = slog.LevelError
	default:
		lvl = slog.LevelInfo
	}
	h := slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{
		Level: lvl,
		ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
			if a.Key == slog.TimeKey {
				a.Value = slog.StringValue(time.Now().Format("15:04:05.000"))
			}
			return a
		},
	})
	slog.SetDefault(slog.New(h))
}
