#!/usr/bin/env bash
# Instala o plugin no Ulanzi Studio (macOS). Não altera nenhuma configuração das suas IAs:
# os hooks do Claude Code / Antigravity são passos manuais descritos no README.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
ID="com.thaina.ctxmon.ulanziPlugin"
SRC="$ROOT/$ID"
PLUGINS="${ULANZI_PLUGINS_DIR:-$HOME/Library/Application Support/Ulanzi/UlanziDeck/Plugins}"
SDK_REPO="https://github.com/UlanziTechnology/plugin-common-node.git"

for bin in node npm git; do
  command -v "$bin" >/dev/null || { echo "faltando: $bin" >&2; exit 1; }
done
[ -d "$PLUGINS" ] || { echo "Ulanzi Studio não encontrado em: $PLUGINS (abra o app uma vez)" >&2; exit 1; }

# SDK oficial da Ulanzi (Apache-2.0), baixado em vez de versionado
if [ ! -f "$SRC/plugin/plugin-common-node/index.js" ]; then
  tmp="$(mktemp -d)"
  git clone --depth 1 "$SDK_REPO" "$tmp/sdk"
  mkdir -p "$SRC/plugin/plugin-common-node"
  cp -R "$tmp/sdk/." "$SRC/plugin/plugin-common-node/"
  rm -r "$SRC/plugin/plugin-common-node/.git" "$tmp/sdk" && rmdir "$tmp"
fi

( cd "$SRC" && npm install --omit=dev --no-audit --no-fund )

ln -sfn "$SRC" "$PLUGINS/$ID"
echo "Plugin instalado em: $PLUGINS/$ID"
echo
echo "Próximos passos:"
echo "  1. Configure o coletor nas suas IAs (veja 'Hooks' no README). Caminho do coletor:"
echo "       $ROOT/tap/tap.mjs"
echo "  2. Feche e abra o Ulanzi Studio."
echo "  3. Arraste a ação 'Janela do Claude' (categoria 'Claude Code') para as teclas."
