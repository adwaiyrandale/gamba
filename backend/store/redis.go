package store

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

const roomTTL = 24 * time.Hour

type RedisStore struct {
	client *redis.Client
}

func NewRedis(url string) (*RedisStore, error) {
	opts, err := redis.ParseURL(url)
	if err != nil {
		return nil, err
	}
	c := redis.NewClient(opts)
	if err := c.Ping(context.Background()).Err(); err != nil {
		return nil, fmt.Errorf("redis ping: %w", err)
	}
	return &RedisStore{client: c}, nil
}

// Room

func (s *RedisStore) SetRoom(ctx context.Context, r *Room) error {
	b, err := json.Marshal(r)
	if err != nil {
		return err
	}
	pipe := s.client.Pipeline()
	pipe.Set(ctx, roomKey(r.Code), b, roomTTL)
	pipe.SAdd(ctx, allRoomsKey, r.Code)
	_, err = pipe.Exec(ctx)
	return err
}

// AllRoomCodes returns every room code the store currently knows about.
func (s *RedisStore) AllRoomCodes(ctx context.Context) ([]string, error) {
	return s.client.SMembers(ctx, allRoomsKey).Result()
}

func (s *RedisStore) GetRoom(ctx context.Context, code string) (*Room, error) {
	b, err := s.client.Get(ctx, roomKey(code)).Bytes()
	if err == redis.Nil {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var r Room
	return &r, json.Unmarshal(b, &r)
}

func (s *RedisStore) TouchRoom(ctx context.Context, code string) {
	s.client.Expire(ctx, roomKey(code), roomTTL)
}

// Player

func (s *RedisStore) SetPlayer(ctx context.Context, p *Player) error {
	b, err := json.Marshal(p)
	if err != nil {
		return err
	}
	pipe := s.client.Pipeline()
	pipe.Set(ctx, playerKey(p.RoomCode, p.ID), b, roomTTL)
	pipe.SAdd(ctx, playersKey(p.RoomCode), p.ID)
	pipe.Expire(ctx, playersKey(p.RoomCode), roomTTL)
	_, err = pipe.Exec(ctx)
	return err
}

func (s *RedisStore) GetPlayer(ctx context.Context, roomCode, playerID string) (*Player, error) {
	b, err := s.client.Get(ctx, playerKey(roomCode, playerID)).Bytes()
	if err == redis.Nil {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var p Player
	return &p, json.Unmarshal(b, &p)
}

func (s *RedisStore) GetPlayers(ctx context.Context, roomCode string) ([]*Player, error) {
	ids, err := s.client.SMembers(ctx, playersKey(roomCode)).Result()
	if err != nil {
		return nil, err
	}
	players := make([]*Player, 0, len(ids))
	for _, id := range ids {
		p, err := s.GetPlayer(ctx, roomCode, id)
		if err != nil || p == nil {
			continue
		}
		players = append(players, p)
	}
	return players, nil
}

// Rebuy requests

func (s *RedisStore) SetRebuyRequest(ctx context.Context, req *RebuyRequest) error {
	b, err := json.Marshal(req)
	if err != nil {
		return err
	}
	pipe := s.client.Pipeline()
	pipe.Set(ctx, rebuyKey(req.RoomCode, req.ID), b, roomTTL)
	pipe.SAdd(ctx, rebuysKey(req.RoomCode), req.ID)
	pipe.Expire(ctx, rebuysKey(req.RoomCode), roomTTL)
	_, err = pipe.Exec(ctx)
	return err
}

func (s *RedisStore) GetRebuyRequest(ctx context.Context, roomCode, reqID string) (*RebuyRequest, error) {
	b, err := s.client.Get(ctx, rebuyKey(roomCode, reqID)).Bytes()
	if err == redis.Nil {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var req RebuyRequest
	return &req, json.Unmarshal(b, &req)
}

func (s *RedisStore) DeleteRebuyRequest(ctx context.Context, roomCode, reqID string) error {
	pipe := s.client.Pipeline()
	pipe.Del(ctx, rebuyKey(roomCode, reqID))
	pipe.SRem(ctx, rebuysKey(roomCode), reqID)
	_, err := pipe.Exec(ctx)
	return err
}

func (s *RedisStore) GetPendingRebuys(ctx context.Context, roomCode string) ([]*RebuyRequest, error) {
	ids, err := s.client.SMembers(ctx, rebuysKey(roomCode)).Result()
	if err != nil {
		return nil, err
	}
	reqs := make([]*RebuyRequest, 0, len(ids))
	for _, id := range ids {
		req, err := s.GetRebuyRequest(ctx, roomCode, id)
		if err != nil || req == nil {
			continue
		}
		if req.Status == "pending" {
			reqs = append(reqs, req)
		}
	}
	return reqs, nil
}

const allRoomsKey = "rooms:all"

func roomKey(code string) string         { return "room:" + code }
func playerKey(code, id string) string   { return "player:" + code + ":" + id }
func playersKey(code string) string      { return "players:" + code }
func rebuyKey(code, id string) string    { return "rebuy:" + code + ":" + id }
func rebuysKey(code string) string       { return "rebuys:" + code }
