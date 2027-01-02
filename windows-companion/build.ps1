$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  throw "Python 3.11+ is required. Install it from https://www.python.org/downloads/windows/ and reopen PowerShell."
}

python -c "import sys; assert sys.version_info >= (3,11), 'Python 3.11 or newer is required'"
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m PyInstaller --noconfirm --clean --onefile --windowed --name BREVIMO-JARVIS --collect-all keyring --collect-all playwright --collect-all pyautogui --collect-all pyperclip brevimo_companion.py
Write-Host ""
Write-Host "Built: $PSScriptRoot\dist\BREVIMO-JARVIS.exe" -ForegroundColor Green
