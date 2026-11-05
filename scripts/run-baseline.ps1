# --- scripts/run-baseline.ps1 ---
# ЛР0: Полный замер baseline одной командой.
# Выполняет: seed -> warmup -> 27 прогонов k6 (3 сценария × 3 уровня × 3 повтора)
# с параллельным сбором метрик ресурсов через docker stats.
#
# Запуск (из корня проекта):
#   powershell -ExecutionPolicy Bypass -File scripts/run-baseline.ps1
#
# Результаты в results/:
#   - <scenario>-<level>-run<N>.json   (сырые данные k6)
#   - monitoring.csv                   (CPU/RAM контейнеров каждые 2 с)
#   - summary.txt                      (лог всех запусков)

param(
    [int]$Runs = 3,
    [string[]]$Scenarios = @('s1-read', 's2-write', 's3-mixed'),
    [string[]]$Levels = @('low', 'medium', 'high'),
    [switch]$SkipSeed,
    [switch]$SkipWarmup
)

$ErrorActionPreference = 'Continue'
$ResultsDir = Join-Path $PSScriptRoot '..\results'
$MonitorCsv = Join-Path $ResultsDir 'monitoring.csv'
$SummaryLog = Join-Path $ResultsDir 'summary.txt'

New-Item -ItemType Directory -Force -Path $ResultsDir | Out-Null

function Log($msg) {
    $ts = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    $line = "[$ts] $msg"
    Write-Host $line
    Add-Content -Path $SummaryLog -Value $line -Encoding utf8
}

# --- 0. Проверки окружения ---
Log "=== ЛР0 Baseline ==="
Log "Runs per (scenario,level): $Runs"

if (-not (Get-Command k6 -ErrorAction SilentlyContinue)) {
    Log "ERROR: k6 not found in PATH. Install: choco install k6"
    exit 1
}

$null = docker compose ps 2>&1
if ($LASTEXITCODE -ne 0) {
    Log "ERROR: docker compose not available"
    exit 1
}

# --- 1. (Опционально) seed ---
if (-not $SkipSeed) {
    Log "Step 1: reseed database (TRUNCATE + 50k users)..."
    docker exec zeer_api node /app/scripts/seed.js | Out-Null
    if ($LASTEXITCODE -ne 0) { Log "ERROR: seed failed"; exit 1 }
    Log "Seed OK"
} else {
    Log "Step 1: skipped (--SkipSeed)"
}

# --- 2. (Опционально) warmup ---
if (-not $SkipWarmup) {
    Log "Step 2: warmup (60s, results discarded)..."
    k6 run --quiet scripts/k6/warmup.js | Out-Null
    Log "Warmup done"
} else {
    Log "Step 2: skipped (--SkipWarmup)"
}

# --- 3. Запуск фонового мониторинга ---
Log "Step 3: starting docker stats monitor -> $MonitorCsv"
"timestamp,name,cpu_perc,mem_usage,mem_perc" | Out-File -FilePath $MonitorCsv -Encoding utf8

$monitorJob = Start-Job -ScriptBlock {
    param($csv)
    while ($true) {
        $ts = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
        $stats = docker stats --no-stream --format "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}|{{.MemPerc}}" 2>$null
        foreach ($line in $stats) {
            $parts = $line -split '\|'
            if ($parts.Count -eq 4) {
                "$ts,$($parts[0]),$($parts[1]),$($parts[2]),$($parts[3])" |
                    Out-File -FilePath $csv -Append -Encoding utf8
            }
        }
        Start-Sleep -Seconds 2
    }
} -ArgumentList $MonitorCsv

Log "Monitor job started (id=$($monitorJob.Id))"

# --- 4. Основные прогоны ---
$totalRuns = $Scenarios.Count * $Levels.Count * $Runs
$currentRun = 0

try {
    foreach ($scenario in $Scenarios) {
        foreach ($level in $Levels) {
            # Перед каждым (scenario, level) — ресид, чтобы данные были одинаковыми (п.3.5.3)
            if (-not $SkipSeed) {
                Log "Reseed before $scenario/$level..."
                docker exec zeer_api node /app/scripts/seed.js | Out-Null
            }

            for ($run = 1; $run -le $Runs; $run++) {
                $currentRun++
                $outFile = Join-Path $ResultsDir "$scenario-$level-run$run.json"
                Log "[$currentRun/$totalRuns] k6 $scenario LEVEL=$level run=$run -> $outFile"

                k6 run `
                    --out "json=$outFile" `
                    -e LEVEL=$level `
                    "scripts/k6/$scenario.js" 2>&1 |
                    Select-Object -Last 30 |
                    ForEach-Object { Log "  $_" }

                if ($LASTEXITCODE -ne 0) {
                    Log "  WARNING: k6 exit code $LASTEXITCODE"
                }
            }
        }
    }
} finally {
    Log "Stopping monitor job..."
    Stop-Job $monitorJob -ErrorAction SilentlyContinue
    Remove-Job $monitorJob -Force -ErrorAction SilentlyContinue
}

Log "=== Done. Results in $ResultsDir ==="
Log "Next step: node scripts/aggregate.js"
