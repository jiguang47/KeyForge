# KeyForge 键造局 — 全栈一键启动与就绪自检脚本 (Windows PowerShell)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

function Test-PortOpen([int]$Port) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
    if ($iar.AsyncWaitHandle.WaitOne(350, $false) -and $client.Connected) {
      return $true
    }
    return $false
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

function Test-HttpOk([string]$Url) {
  try {
    $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
    return ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 300)
  } catch {
    return $false
  }
}

Write-Host "[1/5] 预检 Docker Engine 与基础容器 (PostgreSQL :5432 / Redis :6380)..." -ForegroundColor Cyan
$serverVer = docker version --format "{{.Server.Version}}" 2>$null
if (-not $serverVer) {
  $dockerExeCandidates = @(
    "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe",
    "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
  )
  $dockerExe = $dockerExeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($dockerExe) {
    Write-Host "  -> Docker Engine 未运行，正在自动拉起 Docker Desktop 并等待引擎就绪..." -ForegroundColor Yellow
    Start-Process -FilePath $dockerExe
    $engineUp = $false
    for ($w = 0; $w -lt 45; $w++) {
      Start-Sleep -Seconds 2
      $serverVer = docker version --format "{{.Server.Version}}" 2>$null
      if ($serverVer) {
        $engineUp = $true
        break
      }
    }
    if (-not $engineUp) {
      Write-Host "错误：等待 Docker Engine 就绪超时，请确认 Docker Desktop 窗口已完成初始化后重试。" -ForegroundColor Red
      exit 1
    }
  } elseif (-not ((Test-PortOpen 5432) -and (Test-PortOpen 6380))) {
    Write-Host "错误：未检测到运行中的 Docker Engine 或本地 PostgreSQL(:5432)/Redis(:6380)。" -ForegroundColor Red
    exit 1
  }
}

$existingPg = docker ps -a --filter "name=^/keyforge-postgres$" --format "{{.Names}}" 2>$null
$existingRedis = docker ps -a --filter "name=^/keyforge-redis$" --format "{{.Names}}" 2>$null
if (($existingPg -eq "keyforge-postgres") -and ($existingRedis -eq "keyforge-redis")) {
  Write-Host "  -> 复用本机已有容器 keyforge-postgres / keyforge-redis..." -ForegroundColor DarkGray
  docker start keyforge-postgres keyforge-redis | Out-Null
} else {
  docker compose -f "$Root\docker-compose.yml" up -d
}
if ($LASTEXITCODE -ne 0) {
  Write-Host "错误：启动基础容器失败，请检查端口 5432 / 6380 是否被占用。" -ForegroundColor Red
  exit 1
}

$pgReady = $false
for ($i = 0; $i -lt 20; $i++) {
  cmd /c "docker exec keyforge-postgres pg_isready -U keyforge -d keyforge_cs >nul 2>nul"
  if ($LASTEXITCODE -eq 0) {
    $pgReady = $true
    break
  }
  Start-Sleep -Seconds 1
}
if (-not $pgReady) {
  Write-Host "错误：PostgreSQL 容器未能在预期时间内就绪。" -ForegroundColor Red
  exit 1
}

foreach ($db in @("keyforge_ai", "keyforge_commerce")) {
  $exists = (docker exec keyforge-postgres psql -U keyforge -d keyforge_cs -tAc "SELECT 1 FROM pg_database WHERE datname='$db'") -join ""
  if ($LASTEXITCODE -eq 0 -and $exists.Trim() -ne "1") {
    Write-Host "  -> 自动补齐数据库: $db" -ForegroundColor DarkCyan
    docker exec keyforge-postgres psql -U keyforge -d keyforge_cs -c "CREATE DATABASE $db;" | Out-Null
    if ($LASTEXITCODE -ne 0) {
      Write-Host "错误：创建数据库 $db 失败。" -ForegroundColor Red
      exit 1
    }
  }
}

Write-Host "[2/5] 检查并启动 KeyForge Commerce Service (:8001)..." -ForegroundColor Cyan
if (Test-PortOpen 8001) {
  Write-Host "  -> 端口 8001 已在线，跳过重复启动" -ForegroundColor DarkGray
} else {
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\commerce-service'; ..\customer-service\.venv\Scripts\python.exe -m keyforge_commerce.main"
}

Write-Host "[3/5] 检查并启动 KeyForge AI Harness Service (:8002) & Customer Service (:8003)..." -ForegroundColor Cyan
if (Test-PortOpen 8002) {
  Write-Host "  -> 端口 8002 已在线，跳过重复启动" -ForegroundColor DarkGray
} else {
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\ai-service'; .\.venv\Scripts\python.exe -m keyforge.main"
}

if (Test-PortOpen 8003) {
  Write-Host "  -> 端口 8003 已在线，跳过重复启动" -ForegroundColor DarkGray
} else {
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\customer-service'; .\.venv\Scripts\python.exe -m keyforge.main"
}

Write-Host "[4/5] 检查并启动 KeyForge 前端工作台 (:5173)..." -ForegroundColor Cyan
if (Test-PortOpen 5173) {
  Write-Host "  -> 端口 5173 已在线，跳过重复启动" -ForegroundColor DarkGray
} else {
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\frontend'; npm run dev"
}

Write-Host "[5/5] 轮询核验全栈服务健康状态 (最长等待 25 秒)..." -ForegroundColor Cyan
$targets = @(
  @{ Name = "Commerce 商城服务 (:8001)"; Check = { Test-HttpOk "http://127.0.0.1:8001/health" } },
  @{ Name = "AI Harness 服务  (:8002)"; Check = { Test-HttpOk "http://127.0.0.1:8002/health" } },
  @{ Name = "Customer 会话服务 (:8003)"; Check = { Test-HttpOk "http://127.0.0.1:8003/health" } },
  @{ Name = "Frontend 前端界面 (:5173)"; Check = { Test-PortOpen 5173 } }
)

for ($round = 0; $round -lt 25; $round++) {
  $allUp = $true
  foreach ($t in $targets) {
    if (-not (& $t.Check)) { $allUp = $false; break }
  }
  if ($allUp) { break }
  Start-Sleep -Seconds 1
}

Write-Host ""
Write-Host "================ KeyForge 服务状态总览 ================" -ForegroundColor Cyan
foreach ($t in $targets) {
  $ok = & $t.Check
  if ($ok) {
    Write-Host ("  [OK]   {0}" -f $t.Name) -ForegroundColor Green
  } else {
    Write-Host ("  [WAIT] {0} (仍在启动或请查看对应终端窗口)" -f $t.Name) -ForegroundColor Yellow
  }
}
Write-Host "=======================================================" -ForegroundColor Cyan
Write-Host "买家端商城:   http://localhost:5173" -ForegroundColor Green
Write-Host "客服工作台:   http://localhost:5173/?portal=staff" -ForegroundColor Green
Write-Host "AI 运营后台:  http://localhost:5173/?portal=admin" -ForegroundColor Green
