# Tunel USB entre el celular y el backend local (puerto 4000).
#
# Por que existe: la app en el telefono apunta a `localhost:4000`, y eso solo
# llega al PC si `adb reverse` esta activo. Android lo borra cada vez que se
# desconecta el cable, se reinicia el telefono o se reinicia adb, y entonces la
# app dice "Connection refused" aunque el backend este corriendo. Este script
# lo vuelve a poner solo cada vez que el telefono aparece.
#
# Uso (dejarlo abierto mientras se prueba):
#   powershell -ExecutionPolicy Bypass -File scripts\tunel-usb.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\tunel-usb.ps1 -Puerto 4000

param([int]$Puerto = 4000)

$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
if (-not (Test-Path $adb)) {
    Write-Host "No encuentro adb en $adb. Instale Android SDK Platform-Tools." -ForegroundColor Red
    exit 1
}

Write-Host "Tunel USB activo para el puerto $Puerto. Ctrl+C para salir." -ForegroundColor Green
$avisado = @{}

while ($true) {
    $dispositivos = & $adb devices | Select-String "`tdevice$" | ForEach-Object { ($_ -split "`t")[0] }

    foreach ($id in $dispositivos) {
        $actual = & $adb -s $id reverse --list 2>$null
        if (-not ($actual -match "tcp:$Puerto tcp:$Puerto")) {
            & $adb -s $id reverse "tcp:$Puerto" "tcp:$Puerto" | Out-Null
            Write-Host "$(Get-Date -Format HH:mm:ss)  Tunel puesto en $id (localhost:$Puerto -> PC)"
        } elseif (-not $avisado[$id]) {
            Write-Host "$(Get-Date -Format HH:mm:ss)  $id ya tiene el tunel"
        }
        $avisado[$id] = $true
    }

    Start-Sleep -Seconds 3
}
