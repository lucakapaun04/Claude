#!/usr/bin/env bash
# Roblox Game Factory - start everything on macOS/Linux (run from the repo root: ./scripts/start.sh).
# Needs: Docker (PostgreSQL + Redis), Python 3.12+, Node 22, Roblox Studio (macOS), Claude Code (`claude` logged in).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
[ -f .env ] || { cp .env.example .env; echo "Created .env - fill in POSTGRES_PASSWORD, then run again."; exit 1; }
docker compose up -d postgres redis
cd "$root/backend"
[ -d .venv ] || { python3 -m venv .venv; .venv/bin/pip install -e .; }
if [ ! -f .env ]; then
  pw="$(grep '^POSTGRES_PASSWORD=' "$root/.env" | cut -d= -f2-)"
  {
    echo "FACTORY_DATABASE_URL=postgresql+asyncpg://factory:${pw}@localhost:5432/factory"
    echo "FACTORY_REDIS_URL=redis://localhost:6379/0"
    echo "FACTORY_MASTER_KEY=$(.venv/bin/factory gen-master-key)"
    echo "FACTORY_JWT_SECRET=$(python3 -c 'import secrets;print(secrets.token_urlsafe(48))')"
    echo "FACTORY_REFERENCE_DIR=$root/reference"
    echo "FACTORY_WORKSPACE_DIR=$root/games"
  } > .env
  echo "Created backend/.env (back up FACTORY_MASTER_KEY separately)."
fi
.venv/bin/factory migrate
mkdir -p "$root/logs"
nohup .venv/bin/factory api > "$root/logs/api.log" 2>&1 &
nohup .venv/bin/factory worker > "$root/logs/worker.log" 2>&1 &
nohup .venv/bin/factory scheduler > "$root/logs/scheduler.log" 2>&1 &
cd "$root/frontend"
[ -d node_modules ] || npm ci
[ -d .next ] || npm run build
nohup npx next start -p 3000 > "$root/logs/web.log" 2>&1 &
sleep 5
(command -v open >/dev/null && open http://localhost:3000) || echo "Open http://localhost:3000"
