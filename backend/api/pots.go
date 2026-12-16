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

type PotHandler struct {
	redis  *store.RedisStore
	sqlite *store.SQLiteStore
	hub    *ws.Hub
	rooms  *RoomHandler
}

func NewPotHandler(r *store.RedisStore, s *store.SQLiteStore, h *ws.Hub, rh *RoomHandler) *PotHandler {
	return &PotHandler{redis: r, sqlite: s, hub: h, rooms: rh}
}

func (h *PotHandler) LogPot(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]
	_, err := h.rooms.requireHost(r, code)
	if err != nil {
		http.Error(w, err.Error(), http.StatusForbidden)
		return
	}

	var req struct {
		Winners       []string       `json:"winners"`        // player IDs
		Amounts       []int          `json:"amounts"`        // paise per winner (same order)
		ChipBreakdown map[string]int `json:"chip_breakdown"` // optional display
		Note          string         `json:"note"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || len(req.Winners) == 0 {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	for _, a := range req.Amounts {
		if a < 0 {
			http.Error(w, "pot amount must be non-negative", http.StatusBadRequest)
			return
		}
	}

	ctx := r.Context()
	room, _ := h.redis.GetRoom(ctx, code)

	for i, winnerID := range req.Winners {
		if i >= len(req.Amounts) {
			break
		}
		p, _ := h.redis.GetPlayer(ctx, code, winnerID)
		if p == nil {
			continue
		}
		p.CurrentStack += req.Amounts[i]
		p.Net = p.CurrentStack - p.TotalBought
		h.redis.SetPlayer(ctx, p)

		tx := &store.Transaction{
			ID:            uuid.NewString(),
			RoomCode:      code,
			Type:          "pot_win",
			ToPlayer:      winnerID,
			Amount:        req.Amounts[i],
			ChipBreakdown: req.ChipBreakdown,
			Note:          req.Note,
			ApprovedBy:    room.HostToken,
			Timestamp:     time.Now(),
		}
		if len(req.Winners) > 1 {
			tx.Type = "split_pot"
		}
		h.sqlite.InsertTransaction(tx)

		h.hub.Broadcast(code, ws.Message{
			Type:    ws.MsgStackUpdated,
			Payload: p,
		})
	}

	h.rooms.broadcastLeaderboard(ctx, code)
	h.hub.Broadcast(code, ws.Message{
		Type: ws.MsgPotLogged,
		Payload: map[string]interface{}{
			"winners":        req.Winners,
			"amounts":        req.Amounts,
			"chip_breakdown": req.ChipBreakdown,
		},
	})

	var pot int
	for _, a := range req.Amounts {
		pot += a
	}
	slog.Info("pot logged", "code", code, "winners", len(req.Winners), "pot", pot)
	w.WriteHeader(http.StatusNoContent)
}
