package ws

import "github.com/adwaiy/gamba/store"

type MsgType string

const (
	MsgRoomStateFull   MsgType = "room_state_full"
	MsgPlayerJoined    MsgType = "player_joined"
	MsgPlayerLeft      MsgType = "player_left"
	MsgStackUpdated    MsgType = "stack_updated"
	MsgLeaderboard     MsgType = "leaderboard"
	MsgPotLogged       MsgType = "pot_logged"
	MsgRebuyRequested  MsgType = "rebuy_requested"
	MsgRebuyApproved   MsgType = "rebuy_approved"
	MsgRebuyDenied     MsgType = "rebuy_denied"
	MsgSessionEnded    MsgType = "session_ended"
	MsgPing            MsgType = "ping"
	MsgRebuyRequest    MsgType = "rebuy_request"
	MsgCashoutRequest  MsgType = "cashout_request"
)

type Message struct {
	Type    MsgType     `json:"type"`
	Payload interface{} `json:"payload,omitempty"`
}

type RoomStatePayload struct {
	Room    *store.Room     `json:"room"`
	Players []*store.Player `json:"players"`
}

type LeaderboardEntry struct {
	PlayerID string `json:"player_id"`
	Name     string `json:"name"`
	Stack    int    `json:"stack"`
	Net      int    `json:"net"`
	Status   string `json:"status"`
}
