package api

import (
	"net/http"

	"github.com/adwaiy/gamba/ws"
	"github.com/gorilla/mux"
	gorillaws "github.com/gorilla/websocket"
)

var upgrader = gorillaws.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

type WSHandler struct {
	hub   *ws.Hub
	redis interface{} // store.RedisStore — passed for initial room_state_full
	rooms *RoomHandler
}

func NewWSHandler(hub *ws.Hub, rh *RoomHandler) *WSHandler {
	return &WSHandler{hub: hub, rooms: rh}
}

func (h *WSHandler) ServeWS(w http.ResponseWriter, r *http.Request) {
	code := mux.Vars(r)["code"]

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}

	client := ws.NewClient(h.hub, code, conn)
	h.hub.Register(code, client)

	// send full state on connect
	h.rooms.broadcastRoomState(r.Context(), code)

	go client.Run()
}
