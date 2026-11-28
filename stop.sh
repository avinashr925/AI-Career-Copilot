#!/usr/bin/env bash
# Stop script for AI Career Copilot
echo "🛑 Stopping all AI Career Copilot processes and containers..."

# 1. Stop local dev node and python processes on ports 3000, 4000, 8000
lsof -ti :3000 | xargs kill -9 2>/dev/null || true
lsof -ti :4000 | xargs kill -9 2>/dev/null || true
lsof -ti :8000 | xargs kill -9 2>/dev/null || true

# 2. Stop Docker Compose if running
if command -v docker &> /dev/null; then
  docker compose down 2>/dev/null || true
  docker stop copilot-mongo copilot-redis 2>/dev/null || true
fi

echo "✅ All services stopped."
