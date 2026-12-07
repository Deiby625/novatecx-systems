$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Push-Location $projectRoot
try {
    pnpm exec tsx infra/scripts/restore-test.ts
    if ($LASTEXITCODE -ne 0) { throw 'La prueba de restauración falló. No usar estos resultados para aprobar staging.' }
} finally { Pop-Location }
