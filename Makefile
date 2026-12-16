.PHONY: dev backend frontend redis

redis:
	docker-compose up -d redis

backend:
	cd backend && go run main.go

frontend:
	cd frontend && npm run dev

dev:
	@echo "Run 'make redis', 'make backend', 'make frontend' in separate terminals"
