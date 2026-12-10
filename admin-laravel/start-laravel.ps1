$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Starting LaSO Laravel Admin Web via WSL PHP 8.4 on http://127.0.0.1:8000 ..."
wsl -e bash -lc "cd '/mnt/c/Users/HP/OneDrive/画像/ドキュメント/Internship/Laso/admin-laravel' && bash ./start-laravel.sh"
