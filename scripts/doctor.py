#!/usr/bin/env python3
"""Boot self-check script (`make doctor`) for AI Career Copilot."""
from __future__ import annotations

import asyncio
import json
import os
import socket
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GREEN = "\033[92m"
RED = "\033[91m"
YELLOW = "\033[93m"
RESET = "\033[0m"


def parse_env(path: Path) -> dict[str, str]:
    vals: dict[str, str] = {}
    if not path.exists():
        return vals
    for line in path.read_text().splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        k, v = s.split("=", 1)
        vals[k.strip()] = v.strip().strip('"').strip("'")
    return vals


def check_env() -> tuple[bool, str]:
    required_files = [
        ROOT / ".env",
        ROOT / "backend" / ".env",
        ROOT / "ai-service" / ".env",
        ROOT / "frontend" / ".env",
    ]
    missing = [str(p.relative_to(ROOT)) for p in required_files if not p.exists()]
    if missing:
        return False, f"Missing env files: {', '.join(missing)}"

    back = parse_env(ROOT / "backend" / ".env")
    ai = parse_env(ROOT / "ai-service" / ".env")
    for k in ("INTERNAL_API_SECRET", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"):
        if len(back.get(k, "")) < 32:
            return False, f"backend/.env {k} must be >= 32 chars"
    if back.get("INTERNAL_API_SECRET") != ai.get("INTERNAL_API_SECRET"):
        return False, "INTERNAL_API_SECRET mismatch between backend/.env and ai-service/.env"
    if not ai.get("DATABASE_URL"):
        return False, "ai-service/.env DATABASE_URL missing"
    if not (ai.get("GEMINI_API_KEY") or ai.get("OPENAI_API_KEY") or ai.get("ANTHROPIC_API_KEY")):
        return False, "No LLM API key set in ai-service/.env"
    return True, "All .env files present, secrets >= 32 chars and synced"


async def check_postgres() -> tuple[bool, str]:
    import asyncpg

    ai = parse_env(ROOT / "ai-service" / ".env")
    dsn = ai["DATABASE_URL"].replace("postgresql+asyncpg://", "postgresql://")
    try:
        conn = await asyncpg.connect(dsn, timeout=5)
        ext = await conn.fetchval("SELECT extname FROM pg_extension WHERE extname = 'vector'")
        await conn.close()
        if ext != "vector":
            return False, "Postgres connected, but pgvector extension is NOT enabled"
        return True, "Connected & pgvector extension active"
    except Exception as exc:
        return False, f"Postgres unreachable: {exc}"


def check_migrations() -> tuple[bool, str]:
    alembic_bin = ROOT / "ai-service" / "venv" / "bin" / "alembic"
    try:
        cur = subprocess.check_output(
            [str(alembic_bin), "current"], cwd=str(ROOT / "ai-service"), text=True, stderr=subprocess.STDOUT
        ).strip()
        heads = subprocess.check_output(
            [str(alembic_bin), "heads"], cwd=str(ROOT / "ai-service"), text=True, stderr=subprocess.STDOUT
        ).strip()
        cur_rev = cur.splitlines()[-1].split()[0] if cur else ""
        head_rev = heads.splitlines()[-1].split()[0] if heads else ""
        if cur_rev and head_rev and cur_rev == head_rev:
            return True, f"At head ({cur_rev})"
        return False, f"Not at head (current={cur_rev or 'none'}, head={head_rev})"
    except Exception as exc:
        return False, f"Alembic check failed: {exc}"


def check_mongo() -> tuple[bool, str]:
    back = parse_env(ROOT / "backend" / ".env")
    uri = back.get("MONGO_URI", "mongodb://localhost:27017/career-copilot")
    # Extract host:port for TCP + try mongosh or pymongo if installed
    host_part = uri.split("://", 1)[-1].split("/")[0].split("@")[-1]
    host, _, port_s = host_part.partition(":")
    port = int(port_s or 27017)
    try:
        with socket.create_connection((host, port), timeout=3):
            pass
        return True, f"Reachable at {host}:{port}"
    except Exception as exc:
        return False, f"MongoDB unreachable at {host}:{port}: {exc}"


def check_redis() -> tuple[bool, str]:
    back = parse_env(ROOT / "backend" / ".env")
    url = back.get("REDIS_URL", "redis://localhost:6379")
    host_part = url.split("://", 1)[-1].split("/")[0].split("@")[-1]
    host, _, port_s = host_part.partition(":")
    port = int(port_s or 6379)
    try:
        with socket.create_connection((host, port), timeout=3) as s:
            s.sendall(b"*1\r\n$4\r\nPING\r\n")
            resp = s.recv(64)
            if b"PONG" in resp:
                return True, f"PONG from {host}:{port}"
            return False, f"Unexpected Redis response: {resp!r}"
    except Exception as exc:
        return False, f"Redis unreachable at {host}:{port}: {exc}"


def check_http(url: str, headers: dict[str, str] | None = None) -> tuple[bool, str]:
    req = urllib.request.Request(url, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            body = r.read().decode("utf-8", errors="ignore")
            return r.status < 400, f"HTTP {r.status} ({body[:80]})"
    except urllib.error.HTTPError as e:
        return False, f"HTTP {e.code}"
    except Exception as exc:
        return False, f"Unreachable: {exc}"


async def check_llm() -> tuple[bool, str]:
    sys.path.insert(0, str(ROOT / "ai-service"))
    os.chdir(str(ROOT / "ai-service"))
    try:
        from app.services.llm_client import llm_client

        provider, _, model = llm_client.resolve_provider()
        resp = await llm_client.complete(
            system_prompt="Reply with one word.",
            messages=[{"role": "user", "content": "ping"}],
            max_tokens=16,
            temperature=0.0,
        )
        return True, f"{provider}/{resp.model} ok ({resp.latency_ms}ms)"
    except Exception as exc:
        return False, f"LLM call failed: {exc}"


async def main() -> int:
    ai = parse_env(ROOT / "ai-service" / ".env")
    secret = ai.get("INTERNAL_API_SECRET", "")

    checks: list[tuple[str, bool, str]] = []
    ok, msg = check_env()
    checks.append(("Env & Secrets", ok, msg))

    ok, msg = await check_postgres()
    checks.append(("Postgres + pgvector", ok, msg))

    ok, msg = check_migrations()
    checks.append(("Alembic Migrations", ok, msg))

    ok, msg = check_mongo()
    checks.append(("MongoDB", ok, msg))

    ok, msg = check_redis()
    checks.append(("Redis", ok, msg))

    ok, msg = check_http("http://localhost:8000/health")
    checks.append(("AI Service /health", ok, msg))

    ok, msg = check_http("http://localhost:8000/ready", {"Authorization": f"Bearer {secret}"})
    checks.append(("AI Service /ready (auth)", ok, msg))

    ok, msg = check_http("http://localhost:4000/readiness")
    checks.append(("Gateway /readiness", ok, msg))

    ok, msg = check_http("http://localhost:3000")
    checks.append(("Frontend", ok, msg))

    ok, msg = await check_llm()
    checks.append(("LLM Test Call", ok, msg))

    print("\nAI Career Copilot — Boot Doctor")
    print("=" * 72)
    all_ok = True
    for name, passed, detail in checks:
        badge = f"{GREEN}PASS{RESET}" if passed else f"{RED}FAIL{RESET}"
        print(f"  [{badge}] {name:<26} {detail}")
        if not passed:
            all_ok = False
    print("=" * 72)
    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
