# Lance la plateforme en local (mode démo, base en mémoire, aucune IA en direct).
# Usage : double-cliquer sur run-local.bat, ou :  powershell -ExecutionPolicy Bypass -File .\run-local.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$venvPy = Join-Path $backend ".venv\Scripts\python.exe"

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }

# ---------- prérequis
$py = $null
foreach ($cand in @("py -3.12", "py -3.11", "py -3", "python")) {
    try { $v = & cmd /c "$cand --version" 2>$null; if ($LASTEXITCODE -eq 0 -and $v -match "Python 3\.(1[0-9])") { $py = $cand; break } } catch {}
}
if (-not $py) { Write-Host "Python 3.10+ introuvable. Installez-le depuis https://www.python.org/downloads/ (cochez 'Add to PATH')." -ForegroundColor Red; Read-Host "Entrée pour quitter"; exit 1 }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Write-Host "Node.js introuvable. Installez Node 20+ depuis https://nodejs.org/" -ForegroundColor Red; Read-Host "Entrée pour quitter"; exit 1 }

# ---------- backend
if (-not (Test-Path $venvPy)) {
    Step "Création de l'environnement Python (backend\.venv)"
    & cmd /c "$py -m venv `"$backend\.venv`""
}
if (-not (Test-Path (Join-Path $backend ".venv\.deps-ok"))) {
    Step "Installation des dépendances Python (une seule fois)"
    & $venvPy -m pip install --upgrade pip
    & $venvPy -m pip install fastapi "uvicorn[standard]" pydantic pydantic-settings supabase httpx python-multipart jinja2 playwright pytest pytest-asyncio respx
    Step "Installation de Chromium pour les PDF"
    & $venvPy -m playwright install chromium
    New-Item -ItemType File (Join-Path $backend ".venv\.deps-ok") | Out-Null
}

# ---------- frontend
if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
    Step "Installation des dépendances du frontend (une seule fois, quelques minutes)"
    Push-Location $frontend; npm install; Pop-Location
}

# ---------- lancement
Step "Démarrage du backend sur http://localhost:8000"
$beCmd = "`$env:PYTHONPATH='.'; `$env:FRONTEND_ORIGIN='http://localhost:3000'; `$env:PYTHONIOENCODING='utf-8'; Set-Location '$backend'; & '$venvPy' -m uvicorn app.main:app --host 127.0.0.1 --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $beCmd

Step "Démarrage du frontend sur http://localhost:3000"
$feCmd = "`$env:NEXT_PUBLIC_API_URL='http://localhost:8000'; Set-Location '$frontend'; npm run dev -- -p 3000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $feCmd

Step "Attente du démarrage..."
for ($i = 0; $i -lt 90; $i++) {
    try { Invoke-WebRequest "http://localhost:3000" -UseBasicParsing -TimeoutSec 3 | Out-Null; break } catch { Start-Sleep -Seconds 2 }
}
Start-Process "http://localhost:3000/auth/login"
Write-Host "`nApplication lancée : http://localhost:3000" -ForegroundColor Green
Write-Host "Compte parent démo : parent.lina@demo.edu.tn  /  DemoPassword2026!"
Write-Host "Compte enseignante : enseignante@demo.edu.tn  /  DemoPassword2026!"
Write-Host "Pour arrêter : fermez les deux fenêtres PowerShell (backend et frontend)."
