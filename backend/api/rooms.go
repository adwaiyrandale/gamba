package api

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/adwaiy/gamba/store"
	"github.com/adwaiy/gamba/ws"
	nanoid "github.com/matoous/go-nanoid/v2"
	"github.com/gorilla/mux"
	"github.com/google/uuid"
)

type RoomHandler struct {
	redis  *store.RedisStore
	sqlite *store.SQLiteStore
	hub    *ws.Hub
}

func NewRoomHandler(r *store.RedisStore, s *store.SQLiteStore, h *ws.Hub) *RoomHandler {
	return &RoomHandler{redis: r, sqlite: s, hub: h}
}

func (h *RoomHandler) Create(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name       string `json:"name"`
		SmallBlind int    `json:"small_blind"`
		BigBlind   int    `json:"big_blind"`
		BuyInMin   int    `json:"buy_in_min"`
		BuyInMax   int    `json:"buy_in_max"`
		BuyInStd   int    `json:"buy_in_std"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}

	code, err := uniqueRoomCode(r.Context(), h.redis)
	if err != nil {
		http.Error(w, "could not generate room code", http.StatusInternalServerError)
		return
	}

	room := &store.Room{
		ID:         uuid.NewString(),
		Code:       code,
		Name:       req.Name,
		HostToken:  uuid.NewString(),
		SmallBlind: req.SmallBlind,
		BigBlind:   req.BigBlind,
		BuyInMin:   req.BuyInMin,
		BuyInMax:   req.BuyInMax,
		BuyInStd:   req.BuyInStd,
		Status:     store.RoomWaiting,
		CreatedAt:  time.Now(),
	}

	if err := h.redis.SetRoom(r.Context(), room); err != nil {
		slog.Error("create room: redis write failed", "err", err)
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	slog.Info("room created", "code", room.Code, "name", room.Name,
		"std_buyin", room.BuyInStd)
	jsonResp(w, map[string]string{
		"room_code":  room.Code,
		"host_token": room.HostToken,
	})
}

func (h *RoomHandler) Get(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]
	room, err := h.redis.GetRoom(r.Context(), code)
	if err != nil || room == nil {
		http.Error(w, "room not found", http.StatusNotFound)
		return
	}
	players, _ := h.redis.GetPlayers(r.Context(), code)
	jsonResp(w, map[string]interface{}{"room": room, "players": players})
}

func (h *RoomHandler) Join(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]
	var req struct {
		Name string `json:"name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Name == "" {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	room, err := h.redis.GetRoom(r.Context(), code)
	if err != nil || room == nil {
		http.Error(w, "room not found", http.StatusNotFound)
		return
	}
	if room.Status == store.RoomEnded {
		http.Error(w, "room ended", http.StatusGone)
		return
	}

	p := &store.Player{
		ID:           uuid.NewString(),
		RoomCode:     code,
		Name:         req.Name,
		TotalBought:  room.BuyInStd,
		CurrentStack: room.BuyInStd,
		Status:       store.PlayerActive,
		JoinedAt:     time.Now(),
	}
	if err := h.redis.SetPlayer(r.Context(), p); err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	h.hub.Broadcast(code, ws.Message{Type: ws.MsgPlayerJoined, Payload: p})
	h.broadcastLeaderboard(r.Context(), code)

	slog.Info("player joined", "code", code, "player", p.Name, "id", p.ID)
	jsonResp(w, map[string]string{"player_id": p.ID})
}

func (h *RoomHandler) Start(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]
	room, err := h.requireHost(r, code)
	if err != nil {
		http.Error(w, err.Error(), http.StatusForbidden)
		return
	}
	if room.Status != store.RoomWaiting {
		http.Error(w, "room not in waiting state", http.StatusConflict)
		return
	}
	room.Status = store.RoomActive
	h.redis.SetRoom(r.Context(), room)
	h.broadcastRoomState(r.Context(), code)
	slog.Info("session started", "code", code)
	w.WriteHeader(http.StatusNoContent)
}

func (h *RoomHandler) End(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]
	room, err := h.requireHost(r, code)
	if err != nil {
		http.Error(w, err.Error(), http.StatusForbidden)
		return
	}
	ctx := r.Context()

	// Do NOT fabricate cashout values. CurrentStack only reflects pots won
	// (never bets lost), so auto-cashing at it would manufacture money and
	// break the zero-sum settlement. Players who haven't cashed out are
	// collected on the settlement screen instead.
	now := time.Now()
	room.Status = store.RoomEnded
	room.EndedAt = &now
	h.redis.SetRoom(ctx, room)
	h.hub.Broadcast(code, ws.Message{Type: ws.MsgSessionEnded})
	slog.Info("session ended", "code", code)
	w.WriteHeader(http.StatusNoContent)
}

// helpers

func (h *RoomHandler) requireHost(r *http.Request, code string) (*store.Room, error) {
	token := r.Header.Get("X-Host-Token")
	room, err := h.redis.GetRoom(r.Context(), code)
	if err != nil || room == nil {
		return nil, fmt.Errorf("room not found")
	}
	if room.HostToken != token {
		return nil, fmt.Errorf("forbidden")
	}
	return room, nil
}

func (h *RoomHandler) broadcastLeaderboard(ctx context.Context, code string) {
	players, _ := h.redis.GetPlayers(ctx, code)
	board := make([]ws.LeaderboardEntry, 0, len(players))
	for _, p := range players {
		board = append(board, ws.LeaderboardEntry{
			PlayerID: p.ID,
			Name:     p.Name,
			Stack:    p.CurrentStack,
			Net:      p.Net,
			Status:   string(p.Status),
		})
	}
	h.hub.Broadcast(code, ws.Message{Type: ws.MsgLeaderboard, Payload: board})
}

func (h *RoomHandler) broadcastRoomState(ctx context.Context, code string) {
	room, _ := h.redis.GetRoom(ctx, code)
	players, _ := h.redis.GetPlayers(ctx, code)
	h.hub.Broadcast(code, ws.Message{
		Type:    ws.MsgRoomStateFull,
		Payload: ws.RoomStatePayload{Room: room, Players: players},
	})
}

func uniqueRoomCode(ctx context.Context, r *store.RedisStore) (string, error) {
	for i := 0; i < 10; i++ {
		id, _ := nanoid.Generate("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6)
		existing, _ := r.GetRoom(ctx, id)
		if existing == nil {
			return strings.ToUpper(id), nil
		}
	}
	return "", fmt.Errorf("exhausted retries")
}

func jsonResp(w http.ResponseWriter, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}
