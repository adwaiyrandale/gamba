package store

import (
	"database/sql"
	"encoding/json"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

type SQLiteStore struct {
	db *sql.DB
}

func NewSQLite(path string) (*SQLiteStore, error) {
	db, err := sql.Open("sqlite3", path)
	if err != nil {
		return nil, err
	}
	s := &SQLiteStore{db: db}
	return s, s.migrate()
}

func (s *SQLiteStore) migrate() error {
	_, err := s.db.Exec(`
		CREATE TABLE IF NOT EXISTS transactions (
			id TEXT PRIMARY KEY,
			room_code TEXT NOT NULL,
			type TEXT NOT NULL,
			from_player TEXT,
			to_player TEXT NOT NULL,
			amount INTEGER NOT NULL,
			chip_breakdown TEXT,
			note TEXT,
			approved_by TEXT,
			timestamp DATETIME NOT NULL
		);
		CREATE TABLE IF NOT EXISTS settlements (
			room_code TEXT PRIMARY KEY,
			transfers TEXT NOT NULL,
			generated_at DATETIME NOT NULL
		);
	`)
	return err
}

type Transaction struct {
	ID            string
	RoomCode      string
	Type          string
	FromPlayer    string
	ToPlayer      string
	Amount        int
	ChipBreakdown map[string]int
	Note          string
	ApprovedBy    string
	Timestamp     time.Time
}

func (s *SQLiteStore) InsertTransaction(t *Transaction) error {
	breakdown, _ := json.Marshal(t.ChipBreakdown)
	_, err := s.db.Exec(`
		INSERT INTO transactions (id, room_code, type, from_player, to_player, amount, chip_breakdown, note, approved_by, timestamp)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		t.ID, t.RoomCode, t.Type, t.FromPlayer, t.ToPlayer, t.Amount,
		string(breakdown), t.Note, t.ApprovedBy, t.Timestamp,
	)
	return err
}

func (s *SQLiteStore) GetTransactions(roomCode string) ([]*Transaction, error) {
	rows, err := s.db.Query(
		`SELECT id, room_code, type, from_player, to_player, amount, chip_breakdown, note, approved_by, timestamp
		 FROM transactions WHERE room_code = ? ORDER BY timestamp ASC`, roomCode)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var txs []*Transaction
	for rows.Next() {
		var t Transaction
		var breakdown string
		err := rows.Scan(&t.ID, &t.RoomCode, &t.Type, &t.FromPlayer, &t.ToPlayer,
			&t.Amount, &breakdown, &t.Note, &t.ApprovedBy, &t.Timestamp)
		if err != nil {
			return nil, err
		}
		json.Unmarshal([]byte(breakdown), &t.ChipBreakdown)
		txs = append(txs, &t)
	}
	return txs, nil
}

func (s *SQLiteStore) SaveSettlement(roomCode string, transfers []Transfer) error {
	b, err := json.Marshal(transfers)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(
		`INSERT OR REPLACE INTO settlements (room_code, transfers, generated_at) VALUES (?, ?, ?)`,
		roomCode, string(b), time.Now(),
	)
	return err
}

func (s *SQLiteStore) GetSettlement(roomCode string) ([]Transfer, error) {
	var raw string
	err := s.db.QueryRow(`SELECT transfers FROM settlements WHERE room_code = ?`, roomCode).Scan(&raw)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var transfers []Transfer
	return transfers, json.Unmarshal([]byte(raw), &transfers)
}
