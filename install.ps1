# Instala o plugin no Ulanzi Studio (Windows). Não altera nenhuma configuração das suas IAs:
# os hooks do Claude Code são passos manuais descritos no README.
# Uso (PowerShell):  .\install.ps1
$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Id = 'com.thaina.ctxmon.ulanziPlugin'
$Src = Join-Path $Root $Id
$Plugins = if ($env:ULANZI_PLUGINS_DIR) { $env:ULANZI_PLUGINS_DIR } else { Join-Path $env:APPDATA 'Ulanzi\UlanziDeck\Plugins' }
$SdkRepo = 'https://github.com/UlanziTechnology/plugin-common-node.git'

foreach ($bin in 'node', 'npm', 'git') {
  if (-not (Get-Command $bin -ErrorAction SilentlyContinue)) { throw "faltando: $bin" }
}
if (-not (Test-Path $Plugins)) {
  throw "Ulanzi Studio não encontrado em: $Plugins (abra o app uma vez, ou defina ULANZI_PLUGINS_DIR)"
}

# SDK oficial da Ulanzi (Apache-2.0), baixado em vez de versionado
$Sdk = Join-Path $Src 'plugin\plugin-common-node'
if (-not (Test-Path (Join-Path $Sdk 'index.js'))) {
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ("ctxmon-sdk-" + [guid]::NewGuid())
  git clone --depth 1 $SdkRepo $tmp
  New-Item -ItemType Directory -Force $Sdk | Out-Null
  Get-ChildItem $tmp -Force | Where-Object { $_.Name -ne '.git' } | Copy-Item -Destination $Sdk -Recurse -Force
  Remove-Item $tmp -Recurse -Force
}

Push-Location $Src
try { npm install --omit=dev --no-audit --no-fund } finally { Pop-Location }

# Junction (não pede administrador, ao contrário do symlink). Se já existir, remove só o atalho.
$Dest = Join-Path $Plugins $Id
if (Test-Path $Dest) { cmd /c rmdir "`"$Dest`"" }
New-Item -ItemType Junction -Path $Dest -Target $Src | Out-Null

Write-Host "Plugin instalado em: $Dest"
Write-Host ''
Write-Host 'Próximos passos:'
Write-Host '  1. Configure o coletor nas suas IAs (veja "Hooks" no README). Caminho do coletor:'
Write-Host "       $(Join-Path $Root 'tap\tap.mjs')"
Write-Host '  2. Feche e abra o Ulanzi Studio.'
Write-Host '  3. Arraste as ações da categoria "Claude Code" para as teclas.'
