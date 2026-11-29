# Roblox Game Factory - start everything on Windows (run in PowerShell from the repo root).
# Needs: Docker Desktop (for PostgreSQL + Redis), Python 3.12+, Node 22, Roblox Studio, Claude Code (`claude` logged in).
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env"; Write-Host "Created .env - fill in POSTGRES_PASSWORD, then run again."; exit 1 }
docker compose up -d postgres redis
Set-Location "$root\backend"
if (-not (Test-Path ".venv")) { python -m venv .venv; .\.venv\Scripts\pip install -e . }
if (-not (Test-Path ".env")) {
  $pw = (Get-Content "$root\.env" | Select-String "^POSTGRES_PASSWORD=").ToString().Split("=", 2)[1]
  $mk = .\.venv\Scripts\factory gen-master-key
  $jwt = [Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))
  @(
    "FACTORY_DATABASE_URL=postgresql+asyncpg://factory:$pw@localhost:5432/factory",
    "FACTORY_REDIS_URL=redis://localhost:6379/0",
    "FACTORY_MASTER_KEY=$mk",
    "FACTORY_JWT_SECRET=$jwt",
    "FACTORY_REFERENCE_DIR=$root\reference",
    "FACTORY_WORKSPACE_DIR=$root\games"
  ) | Set-Content ".env"
  Write-Host "Created backend\.env (back up FACTORY_MASTER_KEY separately)."
}
.\.venv\Scripts\factory migrate
Start-Process -WindowStyle Minimized .\.venv\Scripts\factory.exe -ArgumentList "api"
Start-Process -WindowStyle Minimized .\.venv\Scripts\factory.exe -ArgumentList "worker"
Start-Process -WindowStyle Minimized .\.venv\Scripts\factory.exe -ArgumentList "scheduler"
Set-Location "$root\frontend"
if (-not (Test-Path "node_modules")) { npm ci }
if (-not (Test-Path ".next")) { npm run build }
Start-Process -WindowStyle Minimized npx -ArgumentList "next","start","-p","3000"
Start-Sleep 5
Start-Process "http://localhost:3000"
