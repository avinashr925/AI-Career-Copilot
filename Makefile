.PHONY: setup dev docker stop doctor test test-ai test-backend build-frontend help

help:
	@echo "AI Career Copilot - Commands:"
	@echo "  make setup        - Create .env files and generate required secrets"
	@echo "  make dev          - Start DBs, run migrations, and launch all services locally"
	@echo "  make docker       - Start full stack in Docker Compose (background)"
	@echo "  make doctor       - Run full boot self-check (env, DBs, migrations, services, LLM)"
	@echo "  make stop         - Stop all running processes and containers"
	@echo "  make test         - Run both Python (pytest) and Node.js (jest) test suites"
	@echo "  make test-ai      - Run Python AI microservice pytest suite"
	@echo "  make test-backend - Run Node.js backend Jest test suite"
	@echo "  make build-frontend - Build Next.js frontend"

setup:
	@chmod +x scripts/setup_env.sh start.sh stop.sh
	@./scripts/setup_env.sh

dev: setup
	./start.sh

docker: setup
	docker compose up -d --build

doctor:
	@./ai-service/venv/bin/python scripts/doctor.py

stop:
	./stop.sh

test: test-ai test-backend

test-ai:
	cd ai-service && source venv/bin/activate && pytest -v

test-backend:
	cd backend && npm test

build-frontend:
	cd frontend && npm run build
