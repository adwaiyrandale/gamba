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

type RebuyHandler struct {
	redis  *store.RedisStore
	sqlite *store.SQLiteStore
	hub    *ws.Hub
	rooms  *RoomHandler
}

func NewRebuyHandler(r *store.RedisStore, s *store.SQLiteStore, h *ws.Hub, rh *RoomHandler) *RebuyHandler {
	return &RebuyHandler{redis: r, sqlite: s, hub: h, rooms: rh}
}

func (h *RebuyHandler) Request(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]
	var req struct {
		PlayerID string `json:"player_id"`
		Amount   int    `json:"amount"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.PlayerID == "" {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}

	ctx := r.Context()
	room, _ := h.redis.GetRoom(ctx, code)
	if room == nil || room.Status != store.RoomActive {
		http.Error(w, "room not active", http.StatusConflict)
		return
	}

	amount := req.Amount
	if amount == 0 {
		amount = room.BuyInStd
	}

	rebuy := &store.RebuyRequest{
		ID:       uuid.NewString(),
		RoomCode: code,
		PlayerID: req.PlayerID,
		Amount:   amount,
		Status:   "pending",
		Created:  time.Now(),
	}
	h.redis.SetRebuyRequest(ctx, rebuy)
	h.hub.Broadcast(code, ws.Message{Type: ws.MsgRebuyRequested, Payload: rebuy})

	slog.Info("rebuy requested", "code", code, "player", req.PlayerID, "amount", amount)
	jsonResp(w, map[string]string{"rebuy_id": rebuy.ID})
}

func (h *RebuyHandler) Decide(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]
	rebuyID := mux.Vars(r)["id"]

	_, err := h.rooms.requireHost(r, code)
	if err != nil {
		http.Error(w, err.Error(), http.StatusForbidden)
		return
	}

	var req struct {
		Action string `json:"action"` // approve | deny
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}

	ctx := r.Context()
	rebuy, _ := h.redis.GetRebuyRequest(ctx, code, rebuyID)
	if rebuy == nil {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}

	if req.Action == "approve" {
		p, _ := h.redis.GetPlayer(ctx, code, rebuy.PlayerID)
		if p != nil {
			p.TotalBought += rebuy.Amount
			p.CurrentStack += rebuy.Amount
			p.Net = p.CurrentStack - p.TotalBought
			p.RebuyCount++
			h.redis.SetPlayer(ctx, p)

			room, _ := h.redis.GetRoom(ctx, code)
			h.sqlite.InsertTransaction(&store.Transaction{
				ID:         uuid.NewString(),
				RoomCode:   code,
				Type:       "rebuy",
				ToPlayer:   p.ID,
				Amount:     rebuy.Amount,
				ApprovedBy: room.HostToken,
				Timestamp:  time.Now(),
			})

			h.hub.Broadcast(code, ws.Message{Type: ws.MsgRebuyApproved, Payload: p})
			h.rooms.broadcastLeaderboard(ctx, code)
		}
	} else {
		h.hub.Broadcast(code, ws.Message{
			Type:    ws.MsgRebuyDenied,
			Payload: map[string]string{"player_id": rebuy.PlayerID, "rebuy_id": rebuyID},
		})
	}

	h.redis.DeleteRebuyRequest(ctx, code, rebuyID)
	slog.Info("rebuy decided", "code", code, "player", rebuy.PlayerID,
		"action", req.Action, "amount", rebuy.Amount)
	w.WriteHeader(http.StatusNoContent)
}
