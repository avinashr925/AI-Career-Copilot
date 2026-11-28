#!/usr/bin/env bash
# ==============================================================================
# AI Career Copilot — Idempotent Environment Setup & Secret Generation
# ==============================================================================
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

ensure_file() {
  local example="$1"
  local target="$2"
  if [ ! -f "$target" ]; then
    cp "$example" "$target"
    echo "Created $target from $example"
  fi
}

ensure_file ".env.example" ".env"
ensure_file "backend/.env.example" "backend/.env"
ensure_file "ai-service/.env.example" "ai-service/.env"
ensure_file "frontend/.env.example" "frontend/.env"

# Generate shared secrets once if missing or placeholder, and sync across services
python3 - <<'PY'
import os, re, secrets
from pathlib import Path

PLACEHOLDERS = {
    "",
    "your_jwt_access_secret_64_char_hex",
    "your_jwt_refresh_secret_64_char_hex",
    "replace_with_a_random_64_char_hex_string",
    "replace_with_a_different_random_64_char_hex_string",
}

def read_env(path: Path) -> dict[str, str]:
    vals = {}
    if not path.exists():
        return vals
    for line in path.read_text().splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        k, v = s.split("=", 1)
        vals[k.strip()] = v.strip().strip('"').strip("'")
    return vals

def set_key(path: Path, key: str, value: str) -> None:
    lines = path.read_text().splitlines() if path.exists() else []
    out = []
    found = False
    for line in lines:
        if re.match(rf"^\s*{re.escape(key)}\s*=", line):
            out.append(f"{key}={value}")
            found = True
        else:
            out.append(line)
    if not found:
        out.append(f"{key}={value}")
    path.write_text("\n".join(out) + "\n")

root_p = Path(".env")
back_p = Path("backend/.env")
ai_p = Path("ai-service/.env")

root_env = read_env(root_p)
back_env = read_env(back_p)
ai_env = read_env(ai_p)

def valid_secret(v: str | None) -> bool:
    return bool(v) and v not in PLACEHOLDERS and len(v) >= 32

internal = next((v for v in [root_env.get("INTERNAL_API_SECRET"), back_env.get("INTERNAL_API_SECRET"), ai_env.get("INTERNAL_API_SECRET")] if valid_secret(v)), None)
if not internal:
    internal = secrets.token_hex(32)

jwt_acc = next((v for v in [root_env.get("JWT_ACCESS_SECRET"), back_env.get("JWT_ACCESS_SECRET")] if valid_secret(v)), None)
if not jwt_acc:
    jwt_acc = secrets.token_hex(32)

jwt_ref = next((v for v in [root_env.get("JWT_REFRESH_SECRET"), back_env.get("JWT_REFRESH_SECRET")] if valid_secret(v)), None)
if not jwt_ref:
    jwt_ref = secrets.token_hex(32)

for p in (root_p, back_p, ai_p):
    if not valid_secret(read_env(p).get("INTERNAL_API_SECRET")):
        set_key(p, "INTERNAL_API_SECRET", internal)

for p in (root_p, back_p):
    if not valid_secret(read_env(p).get("JWT_ACCESS_SECRET")):
        set_key(p, "JWT_ACCESS_SECRET", jwt_acc)
    if not valid_secret(read_env(p).get("JWT_REFRESH_SECRET")):
        set_key(p, "JWT_REFRESH_SECRET", jwt_ref)
    if not read_env(p).get("REDIS_URL"):
        set_key(p, "REDIS_URL", "redis://localhost:6379")

if not read_env(ai_p).get("DATABASE_URL"):
    set_key(ai_p, "DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/career_copilot")
if not read_env(root_p).get("DATABASE_URL"):
    set_key(root_p, "DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/career_copilot")

# Sync frontend/.env to same-origin proxy if still pointing directly or missing
fe_p = Path("frontend/.env")
fe_env = read_env(fe_p)
if not fe_env.get("BACKEND_URL"):
    set_key(fe_p, "BACKEND_URL", "http://localhost:4000")
if not fe_env.get("NEXT_PUBLIC_API_URL"):
    set_key(fe_p, "NEXT_PUBLIC_API_URL", "/api/v1")

print("Environment files and secrets verified.")
PY
