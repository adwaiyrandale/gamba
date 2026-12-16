package store

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"time"
)

// RoomSnapshot is one room plus its players, frozen at snapshot time.
type RoomSnapshot struct {
	Room    *Room     `json:"room"`
	Players []*Player `json:"players"`
}

// StateSnapshot is the full live state of every known room.
type StateSnapshot struct {
	SavedAt time.Time      `json:"saved_at"`
	Rooms   []RoomSnapshot `json:"rooms"`
}

// Snapshot reads every room and its players out of Redis into a serializable
// structure. Used on shutdown to preserve the last game state.
func (s *RedisStore) Snapshot(ctx context.Context) (*StateSnapshot, error) {
	codes, err := s.AllRoomCodes(ctx)
	if err != nil {
		return nil, err
	}
	snap := &StateSnapshot{SavedAt: time.Now()}
	for _, code := range codes {
		room, err := s.GetRoom(ctx, code)
		if err != nil || room == nil {
			continue // expired / evicted — skip
		}
		players, _ := s.GetPlayers(ctx, code)
		snap.Rooms = append(snap.Rooms, RoomSnapshot{Room: room, Players: players})
	}
	return snap, nil
}

// WriteSnapshot atomically writes a state snapshot to path (creating dirs).
func WriteSnapshot(path string, snap *StateSnapshot) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	b, err := json.MarshalIndent(snap, "", "  ")
	if err != nil {
		return err
	}
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

// LoadSnapshot reads a previously written snapshot, if one exists.
func LoadSnapshot(path string) (*StateSnapshot, error) {
	b, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var snap StateSnapshot
	if err := json.Unmarshal(b, &snap); err != nil {
		return nil, err
	}
	return &snap, nil
}
