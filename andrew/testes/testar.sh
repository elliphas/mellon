#!/bin/bash
# Testes do Andrew que rodam fora do Windows: máscara, "só leitura", endereço e a conversa com o conector de verdade (no Node). As janelas não.
# Precisa do pwsh no PATH ou em PWSH=/caminho/pwsh; sem ele, pula.
cd "$(dirname "$0")/../.." || exit 1
P="${PWSH:-$(command -v pwsh)}"
[ -x "$P" ] || { echo "sem pwsh: pulei os testes do Andrew"; exit 0; }
"$P" -NoProfile -File andrew/testes/testar.ps1
