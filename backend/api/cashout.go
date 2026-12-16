package api

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"time"

	"github.com/adwaiy/gamba/store"
	"github.com/adwaiy/gamba/ws"
	"github.com/google/uuid"
	"github.com/gorilla/mux"
)

type CashoutHandler struct {
	redis  *store.RedisStore
	sqlite *store.SQLiteStore
	hub    *ws.Hub
	rooms  *RoomHandler
}

func NewCashoutHandler(r *store.RedisStore, s *store.SQLiteStore, h *ws.Hub, rh *RoomHandler) *CashoutHandler {
	return &CashoutHandler{redis: r, sqlite: s, hub: h, rooms: rh}
}

func (h *CashoutHandler) Cashout(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]
	var req struct {
		PlayerID   string `json:"player_id"`
		FinalStack int    `json:"final_stack"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.PlayerID == "" {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}

	ctx := r.Context()
	p, _ := h.redis.GetPlayer(ctx, code, req.PlayerID)
	if p == nil {
		http.Error(w, "player not found", http.StatusNotFound)
		return
	}

	now := time.Now()
	p.CashOutVal = req.FinalStack
	p.CurrentStack = req.FinalStack
	p.Net = p.CashOutVal - p.TotalBought
	p.Status = store.PlayerCashedOut
	p.CashedAt = &now
	h.redis.SetPlayer(ctx, p)

	room, _ := h.redis.GetRoom(ctx, code)
	h.sqlite.InsertTransaction(&store.Transaction{
		ID:         uuid.NewString(),
		RoomCode:   code,
		Type:       "cash_out",
		ToPlayer:   p.ID,
		Amount:     p.CashOutVal,
		ApprovedBy: room.HostToken,
		Timestamp:  now,
	})

	h.hub.Broadcast(code, ws.Message{Type: ws.MsgStackUpdated, Payload: p})
	h.rooms.broadcastLeaderboard(ctx, code)
	slog.Info("player cashed out", "code", code, "player", p.Name,
		"final", p.CashOutVal, "net", p.Net)
	w.WriteHeader(http.StatusNoContent)
}
