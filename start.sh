#!/usr/bin/env bash
# ==============================================================================
# AI Career Copilot — One-Command Development Launcher
# ==============================================================================
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "======================================================"
echo "Starting AI Career Copilot..."
echo "======================================================"

# 1. Ensure .env files exist and required secrets are populated
bash "$ROOT_DIR/scripts/setup_env.sh"

# 2. Docker Compose full-stack mode
if [ "$1" == "--docker" ] || [ "$1" == "-d" ]; then
  echo "Launching full stack in Docker Compose..."
  docker compose up -d --build
  echo "All containers started. Run 'make doctor' to verify health."
  exit 0
fi

# 3. Ensure Docker daemon is running and start Postgres+pgvector, MongoDB, Redis
if ! command -v docker &> /dev/null || ! docker info &> /dev/null; then
  echo "ERROR: Docker is not running. Start Docker Desktop and try again." >&2
  exit 1
fi

# Detect if MongoDB is already running natively on the host (e.g. Homebrew mongod)
CONTAINER_SERVICES="postgres redis"
if lsof -i :27017 &>/dev/null || nc -z 127.0.0.1 27017 2>/dev/null; then
  echo "  [INFO] MongoDB is already running on host (port 27017). Using host MongoDB."
  echo "Starting Postgres (pgvector) and Redis containers..."
  docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis
else
  echo "Starting Postgres (pgvector), MongoDB, and Redis containers..."
  docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres mongo redis
  CONTAINER_SERVICES="postgres mongo redis"
fi

echo "Waiting for container services to become healthy..."
for svc in $CONTAINER_SERVICES; do
  for i in $(seq 1 30); do
    status=$(docker inspect --format='{{.State.Health.Status}}' "$(docker compose ps -q "$svc")" 2>/dev/null || echo "starting")
    if [ "$status" = "healthy" ]; then
      echo "  [OK] $svc is healthy"
      break
    fi
    if [ "$i" -eq 30 ]; then
      echo "  [FAIL] $svc did not become healthy in time (status: $status)" >&2
      exit 1
    fi
    sleep 2
  done
done

# 4. Run Alembic database migrations for AI Service
echo "Running PostgreSQL Alembic migrations..."
(cd "$ROOT_DIR/ai-service" && source venv/bin/activate && alembic upgrade head)

# Free any stale local dev processes on ports 3000, 4000, 8000
for port in 3000 4000 8000; do
  pids=$(lsof -ti :"$port" 2>/dev/null || true)
  if [ -n "$pids" ]; then
    echo "Stopping existing process on port $port..."
    echo "$pids" | xargs kill -9 2>/dev/null || true
  fi
done

# Trap Ctrl+C (SIGINT/SIGTERM) to kill background child processes cleanly
cleanup() {
  echo ""
  echo "Shutting down local service processes..."
  kill $(jobs -p) 2>/dev/null || true
  wait 2>/dev/null || true
  echo "Local processes stopped."
  exit 0
}
trap cleanup SIGINT SIGTERM EXIT

# 5. Start Python AI Microservice (Port 8000)
echo "Starting Python AI Microservice on http://localhost:8000..."
(cd "$ROOT_DIR/ai-service" && source venv/bin/activate && exec uvicorn app.main:app --host 0.0.0.0 --port 8000) &
PID_AI=$!

# 6. Start Node.js API Gateway (Port 4000)
echo "Starting Node.js API Gateway on http://localhost:4000..."
(cd "$ROOT_DIR/backend" && exec npm run dev) &
PID_BACKEND=$!

# 7. Start Next.js Frontend (Port 3000)
echo "Starting Next.js Frontend on http://localhost:3000..."
(cd "$ROOT_DIR/frontend" && exec npm run dev) &
PID_FRONTEND=$!

# 8. Wait for service health checks
echo "Waiting for services to pass health checks..."
python3 - <<'PY'
import sys, time, urllib.request

targets = [
    ("AI Service", "http://localhost:8000/health"),
    ("API Gateway", "http://localhost:4000/readiness"),
    ("Frontend", "http://localhost:3000"),
]
deadline = time.time() + 60
for name, url in targets:
    while True:
        try:
            with urllib.request.urlopen(url, timeout=3) as r:
                if r.status < 400:
                    print(f"  [OK] {name} ({url}) -> {r.status}")
                    break
        except Exception:
            pass
        if time.time() > deadline:
            print(f"  [FAIL] {name} ({url}) did not become ready within 60s", file=sys.stderr)
            sys.exit(1)
        time.sleep(1.5)
PY

echo ""
echo "======================================================"
echo "AI Career Copilot is LIVE!"
echo "  - Frontend UI:     http://localhost:3000"
echo "  - Backend API:     http://localhost:4000/api/v1"
echo "  - AI Microservice: http://localhost:8000/docs"
echo "======================================================"
echo "Press Ctrl+C anytime to stop all local services."
echo ""

wait
