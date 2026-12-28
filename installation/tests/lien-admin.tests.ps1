# Essais du lien entre Papote Admin et ce PC (28/12) : adresse « papote-installer: », rien d'autre qu'un port et un jeton.
# Sous Windows, le vrai chemin : adresse posée, ouverte par Windows, page servie, puis tout retiré.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'outils-essais.ps1')
$ici = Split-Path $PSScriptRoot -Parent
$exe = (Get-Process -Id $PID).Path
$jeton = '0123456789abcdef0123456789abcdef'

Write-Host 'lien-admin.ps1, ouvrir-depuis-admin.ps1'

Test-Cas 'adresse mal formée, port hors limites, option glissée : rien ne s''ouvre' {
    foreach ($lien in '', 'papote-installer:', "papote-installer:80/$jeton", "papote-installer:50123/$jeton", 'papote-installer:23456/court',
        "papote-installer:23456/$jeton/-Lanceur/x.ps1", "papote-installer:23456/$jeton -Lanceur x.ps1", "PAPOTE:23456/$jeton", "x papote-installer:23456/$jeton") {
        $p = Start-Process $exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $ici 'ouvrir-depuis-admin.ps1')`" `"$lien`"" -PassThru -Wait
        Assert-Vrai ($p.ExitCode -eq 1) "« $lien » : arrêt (code $($p.ExitCode))"
    }
}

if ($PSVersionTable.PSVersion.Major -lt 6 -or $IsWindows) {
    Test-Cas 'Windows ouvre l''adresse : la page de l''installation répond, réservée à Papote Admin' {
        . (Join-Path $ici 'lien-admin.ps1')
        $racine = 'HKCU:\Software\Classes\papote-installer'
        $avant = Test-Path $racine
        Relier-PapoteAdmin
        Relier-PapoteAdmin  # refaite à chaque ouverture : sans effet
        try {
            $port = 0
            foreach ($essai in 23456..23556) { try { $t = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), $essai; $t.Start(); $t.Stop(); $port = $essai; break } catch {} }
            Start-Process "papote-installer:$port/$jeton"
            $r = $null
            for ($i = 0; $i -lt 60 -and -not $r; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing "http://localhost:$port/?k=$jeton" -TimeoutSec 5 } catch { Start-Sleep -Milliseconds 500 } }
            Assert-Vrai ($null -ne $r -and $r.StatusCode -eq 200) 'page servie'
            Assert-Vrai ("$($r.Headers['Content-Security-Policy'])" -match 'frame-ancestors https://app\.mapapote\.fr') 'réservée à Papote Admin'
            Invoke-WebRequest -UseBasicParsing -Method Post "http://localhost:$port/api/action" -Headers @{ 'X-Papote' = $jeton } -Body '{"a":"fermer"}' | Out-Null
        } finally { if (-not $avant) { Remove-Item $racine -Recurse -Force } }
    }
}
Complete-Essais
exit 0
