package api

import (
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/adwaiy/gamba/game"
	"github.com/adwaiy/gamba/store"
	"github.com/gorilla/mux"
)

type SettlementHandler struct {
	redis  *store.RedisStore
	sqlite *store.SQLiteStore
	rooms  *RoomHandler
}

func NewSettlementHandler(r *store.RedisStore, s *store.SQLiteStore, rh *RoomHandler) *SettlementHandler {
	return &SettlementHandler{redis: r, sqlite: s, rooms: rh}
}

func (h *SettlementHandler) Get(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]
	ctx := r.Context()

	players, _ := h.redis.GetPlayers(ctx, code)

	// Gate: settlement is only valid once every player has cashed out with a
	// real chip count. Players still active have an inflated CurrentStack
	// (pots-won only), so computing now would not be zero-sum.
	type pendingPlayer struct {
		PlayerID string `json:"player_id"`
		Name     string `json:"name"`
		Stack    int    `json:"stack"`
	}
	var pending []pendingPlayer
	for _, p := range players {
		if p.Status == store.PlayerActive {
			pending = append(pending, pendingPlayer{p.ID, p.Name, p.CurrentStack})
		}
	}

	standings := buildStandings(players)
	if len(pending) > 0 {
		jsonResp(w, map[string]interface{}{
			"ready":     false,
			"pending":   pending,
			"standings": standings,
			"transfers": []interface{}{},
		})
		return
	}

	transfers, err := h.sqlite.GetSettlement(code)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	if transfers == nil {
		// compute on demand (everyone cashed out → nets are zero-sum)
		nets := make(map[string]int, len(players))
		for _, p := range players {
			nets[p.ID] = p.Net
		}
		transfers = game.MinTransfers(nets)
		h.sqlite.SaveSettlement(code, transfers)
	}

	// enrich with player names
	nameMap := make(map[string]string, len(players))
	for _, p := range players {
		nameMap[p.ID] = p.Name
	}

	type enriched struct {
		FromID   string `json:"from_id"`
		FromName string `json:"from_name"`
		ToID     string `json:"to_id"`
		ToName   string `json:"to_name"`
		Amount   int    `json:"amount"`
		Paid     bool   `json:"paid"`
	}
	out := make([]enriched, len(transfers))
	for i, t := range transfers {
		out[i] = enriched{
			FromID:   t.From,
			FromName: nameMap[t.From],
			ToID:     t.To,
			ToName:   nameMap[t.To],
			Amount:   t.Amount,
			Paid:     t.Paid,
		}
	}

	jsonResp(w, map[string]interface{}{
		"ready":     true,
		"transfers": out,
		"standings": standings,
	})
}

type standing struct {
	PlayerID string `json:"player_id"`
	Name     string `json:"name"`
	Net      int    `json:"net"`
	Status   string `json:"status"`
}

func buildStandings(players []*store.Player) []standing {
	out := make([]standing, 0, len(players))
	for _, p := range players {
		out = append(out, standing{
			PlayerID: p.ID,
			Name:     p.Name,
			Net:      p.Net,
			Status:   string(p.Status),
		})
	}
	return out
}

func (h *SettlementHandler) MarkPaid(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]
	idxStr := mux.Vars(r)["idx"]
	idx, err := strconv.Atoi(idxStr)
	if err != nil {
		http.Error(w, "bad index", http.StatusBadRequest)
		return
	}

	transfers, err := h.sqlite.GetSettlement(code)
	if err != nil || transfers == nil {
		http.Error(w, "settlement not found", http.StatusNotFound)
		return
	}
	if idx < 0 || idx >= len(transfers) {
		http.Error(w, "index out of range", http.StatusBadRequest)
		return
	}

	var req struct {
		Paid bool `json:"paid"`
	}
	json.NewDecoder(r.Body).Decode(&req)
	transfers[idx].Paid = req.Paid
	h.sqlite.SaveSettlement(code, transfers)
	w.WriteHeader(http.StatusNoContent)
}

func (h *SettlementHandler) History(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]
	txs, err := h.sqlite.GetTransactions(code)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	jsonResp(w, map[string]interface{}{"transactions": txs})
}
