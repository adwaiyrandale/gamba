package store

import "time"

type RoomStatus string

const (
	RoomWaiting RoomStatus = "waiting"
	RoomActive  RoomStatus = "active"
	RoomEnded   RoomStatus = "ended"
)

type PlayerStatus string

const (
	PlayerActive    PlayerStatus = "active"
	PlayerCashedOut PlayerStatus = "cashed_out"
	PlayerBusted    PlayerStatus = "busted"
)

type Room struct {
	ID         string     `json:"id"`
	Code       string     `json:"code"`
	Name       string     `json:"name"`
	HostToken  string     `json:"host_token"`
	SmallBlind int        `json:"small_blind"`
	BigBlind   int        `json:"big_blind"`
	BuyInMin   int        `json:"buy_in_min"`
	BuyInMax   int        `json:"buy_in_max"`
	BuyInStd   int        `json:"buy_in_std"`
	Status     RoomStatus `json:"status"`
	CreatedAt  time.Time  `json:"created_at"`
	EndedAt    *time.Time `json:"ended_at,omitempty"`
}

type Player struct {
	ID           string       `json:"id"`
	RoomCode     string       `json:"room_code"`
	Name         string       `json:"name"`
	TotalBought  int          `json:"total_bought"`
	CurrentStack int          `json:"current_stack"`
	CashOutVal   int          `json:"cash_out_val"`
	Net          int          `json:"net"`
	RebuyCount   int          `json:"rebuy_count"`
	Status       PlayerStatus `json:"status"`
	JoinedAt     time.Time    `json:"joined_at"`
	CashedAt     *time.Time   `json:"cashed_at,omitempty"`
}

type RebuyRequest struct {
	ID       string    `json:"id"`
	RoomCode string    `json:"room_code"`
	PlayerID string    `json:"player_id"`
	Amount   int       `json:"amount"`
	Status   string    `json:"status"` // pending | approved | denied
	Created  time.Time `json:"created"`
}

type Transfer struct {
	From   string `json:"from"`
	To     string `json:"to"`
	Amount int    `json:"amount"`
	Paid   bool   `json:"paid"`
}
