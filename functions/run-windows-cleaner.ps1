$ErrorActionPreference = 'Stop'
$env:CHAT120_FIREBASE_TOOLS = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'firebase-tools.path') -Raw).Trim()
$log = Join-Path $PSScriptRoot 'last-run.log'
$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'
$scriptFile = Join-Path $PSScriptRoot 'clean-expired.mjs'
Get-Date -Format o | Set-Content -LiteralPath $log
try {
    & $node $scriptFile --scheduled 2>&1 | Add-Content -LiteralPath $log
    exit $LASTEXITCODE
} catch {
    'Cleaner failed. Check the Firebase CLI login, installed tools and network connection.' | Add-Content -LiteralPath $log
    exit 1
}
