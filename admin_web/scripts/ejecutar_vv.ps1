# Ejecuta exclusivamente los tests VV con peticiones HTTP simuladas.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location $root
try {
  New-Item -ItemType Directory -Force -Path 'evidencias' | Out-Null
  $archivo = Join-Path (Get-Location).Path ("evidencias\vitest_vv_{0}.txt" -f (Get-Date -Format 'yyyyMMdd_HHmmss'))
  Write-Host 'MicroplastIA - Ejecutando pruebas de Verificacion y Validacion Angular...' -ForegroundColor Cyan
  Write-Host 'No deben realizarse solicitudes HTTP reales a Supabase.'
  & npm test -- '--watch=false' '--include=**/*-vv.spec.ts' 2>&1 | Tee-Object -FilePath $archivo
  $codigo = $LASTEXITCODE
  Write-Host "Registro de la ejecucion: $archivo"
  if ($codigo -ne 0) { Write-Warning "La ejecucion termino con codigo $codigo; revisa los fallos." }
  exit $codigo
} finally {
  Pop-Location
}
