# Starts the database, the API and Expo so a phone on the same Wi-Fi can open the app.
$root = $PSScriptRoot
foreach ($port in 5119, 8081) {
  if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
    Write-Host "Port $port dolu. Acik kalan onizlemeyi kapatip tekrar dene."
    exit 1
  }
}
docker compose -f "$root\backend\docker-compose.yml" up -d --wait
if ($LASTEXITCODE -ne 0) { Write-Host 'Veritabani acilmadi. Docker Desktop calisiyor mu?'; exit 1 }
Start-Process dotnet -ArgumentList 'run', '--launch-profile', 'lan' -WorkingDirectory "$root\backend\src\YdsApp.Api"
Set-Location "$root\mobile"
npx expo start
