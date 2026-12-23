# AI video editor with Remotion - one-time setup on a Windows 10/11 PC.
# Run from this folder:  powershell -ExecutionPolicy Bypass -File setup.ps1
# Options:  -Indic   also download the bigger speech model for Gujarati / Hindi (about 1.5 GB)
#           -Test    render a short demo afterwards to prove everything works
#           -NoRemotion   only the automatic footage editor (reel.py)
# Safe to run again: finished steps are skipped.
param([switch]$Indic, [switch]$Test, [switch]$NoRemotion)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
Set-Location -LiteralPath $PSScriptRoot
$links = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links"

function Step($m) { Write-Host "`n==> $m" -ForegroundColor Cyan }
function Have($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Update-Path { $env:PATH = [Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" + [Environment]::GetEnvironmentVariable("PATH", "User") + ";$links;$env:PATH" }
function Assert-Ok($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE). See 'If something fails' in SETUP.md." } }
function Install-App($id, $name) {
    if (-not (Have "winget")) { throw "winget is missing. Install 'App Installer' from the Microsoft Store, then run setup again. (Needed for: $name)" }
    Write-Host "Installing $name with winget..."
    winget install -e --id $id --accept-package-agreements --accept-source-agreements --silent
    Update-Path
}
function Test-Py312 { if (-not (Have "py")) { return $false }; $old = $ErrorActionPreference; $ErrorActionPreference = "SilentlyContinue"; & py -3.12 --version *> $null; $ok = $LASTEXITCODE -eq 0; $ErrorActionPreference = $old; return $ok }
function Get-Tool($file, $url, $sha) {
    $out = Join-Path "tools" $file
    if ((Test-Path $out) -and ((Get-FileHash $out -Algorithm SHA256).Hash -eq $sha)) { Write-Host "$file already there."; return }
    Write-Host "Downloading $file ..."
    $part = "$out.part"
    & curl.exe -L --fail --silent --show-error --retry 10 --retry-delay 3 -C - -o $part $url
    Assert-Ok "Download of $file"
    if ((Get-FileHash $part -Algorithm SHA256).Hash -ne $sha) { Remove-Item $part; throw "$file does not match its known fingerprint, so it was deleted. Run setup again." }
    Move-Item -Force $part $out
}
Update-Path

Step "1/6 Python 3.12"
if (-not (Test-Py312)) { Install-App "Python.Python.3.12" "Python 3.12" }
if (-not (Test-Py312)) { throw "Python 3.12 is installed but not visible yet. Close this window and run setup again." }
& py -3.12 --version

Step "2/6 FFmpeg"
if (-not (Have "ffmpeg")) { Install-App "Gyan.FFmpeg" "FFmpeg (full build)" }
if (-not (Have "ffmpeg")) { throw "FFmpeg is installed but not visible yet. Close this window and run setup again." }
ffmpeg -hide_banner -version | Select-Object -First 1

Step "3/6 Python packages (.venv)"
if (-not (Test-Path ".venv\Scripts\python.exe")) { & py -3.12 -m venv .venv; Assert-Ok "Creating .venv" }
& .\.venv\Scripts\python.exe -m pip install --disable-pip-version-check -q -r requirements.txt
Assert-Ok "Python packages"
& .\.venv\Scripts\python.exe -c "import faster_whisper, av, numpy, scipy, PIL, yaml, onnxruntime; print('Python packages OK')"
Assert-Ok "Python package check"

Step "4/6 AI tools: person cutout + noise removal"
New-Item -ItemType Directory -Force tools | Out-Null
Get-Tool "rvm_mobilenetv3_fp32.onnx" "https://github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/rvm_mobilenetv3_fp32.onnx" "88d4531297118f595bf2fd60f6f566aec2e559393802d1f436c380f0cbbd2828"
Get-Tool "deep-filter.exe" "https://github.com/Rikorose/DeepFilterNet/releases/download/v0.5.6/deep-filter-0.5.6-x86_64-pc-windows-msvc.exe" "75e11fa16445f560cb6b021521ddb89e89270d13b83089705d98776f58fd7915"

if ($NoRemotion) { Step "5/6 Remotion skipped" }
else {
    Step "5/6 Node.js + Remotion"
    if (-not (Have "node")) { Install-App "OpenJS.NodeJS.LTS" "Node.js LTS" }
    if (-not (Have "node")) { throw "Node.js is installed but not visible yet. Close this window and run setup again." }
    node --version
    Push-Location Remotion
    try {
        & npm.cmd ci --no-audit --no-fund --prefer-offline; Assert-Ok "npm ci"
        node node_modules/@remotion/cli/remotion-cli.js browser ensure; Assert-Ok "Render browser"
        node scripts/sync.mjs; Assert-Ok "Sync"
        node node_modules/typescript/bin/tsc --noEmit; Assert-Ok "Remotion type check"
        Write-Host "Remotion OK"
    } finally { Pop-Location }
}

Step "6/6 Speech model"
if ($Indic) {
    Write-Host "Downloading the 'medium' model for Gujarati / Hindi (about 1.5 GB, once per PC)..."
    & .\.venv\Scripts\python.exe -c "from faster_whisper import download_model; download_model('medium')"; Assert-Ok "Speech model"
} else { Write-Host "Downloads by itself the first time you make a reel with speech (small: 500 MB, Gujarati/Hindi medium: 1.5 GB)." }
foreach ($d in "Raw", "Export", "Brands", "Reference", "Music") { New-Item -ItemType Directory -Force $d | Out-Null }

if ($Test -and -not $NoRemotion) {
    Step "Demo render"
    & .\.venv\Scripts\python.exe testimonial.py build demo-clinic testimonial-demo; Assert-Ok "Demo build"
    & .\.venv\Scripts\python.exe testimonial.py render demo-clinic testimonial-demo --draft; Assert-Ok "Demo render"
    Write-Host "Watch Export\demo-clinic\testimonial-demo_draft.mp4"
}
Write-Host "`nSetup done. Open this folder in Claude Code and describe the video you want." -ForegroundColor Green
