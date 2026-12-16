package config

import "os"

type Config struct {
	RedisURL     string
	SQLitePath   string
	Port         string
	FrontendURL  string
	SnapshotPath string
	LogLevel     string
}

func Load() Config {
	return Config{
		RedisURL:     getEnv("REDIS_URL", "redis://localhost:6379"),
		SQLitePath:   getEnv("SQLITE_PATH", "./gamba.db"),
		Port:         getEnv("PORT", "8080"),
		FrontendURL:  getEnv("FRONTEND_URL", "http://localhost:5173"),
		SnapshotPath: getEnv("SNAPSHOT_PATH", "./data/last-state.json"),
		LogLevel:     getEnv("LOG_LEVEL", "info"),
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
