# KeyForge 键造局 — 全栈一键启动脚本 (Windows PowerShell)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "[1/4] 检查本地 PostgreSQL(:5432) 与 Redis(:6379) 容器..." -ForegroundColor Cyan
docker compose -f "$Root\docker-compose.yml" up -d 2>$null
Start-Sleep -Seconds 2

Write-Host "[2/4] 启动 KeyForge Commerce Service (:8001)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\commerce-service'; ..\customer-service\.venv\Scripts\python.exe -m keyforge_commerce.main"

Write-Host "[3/4] 启动 KeyForge AI Harness Service (:8002) & Customer Service (:8003)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\ai-service'; .\.venv\Scripts\python.exe -m keyforge.main"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\customer-service'; .\.venv\Scripts\python.exe -m keyforge.main"

Write-Host "[4/4] 启动 KeyForge Notion 风格前端工作台 (:5173)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\frontend'; npm run dev"

Write-Host "全部服务已启动！浏览器访问: http://localhost:5173" -ForegroundColor Green
