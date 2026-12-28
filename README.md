# ctxmon-deck

Um bichinho por janela de IA aberta no terminal, nas teclas de um **Ulanzi D200**, mostrando **quanto do contexto já foi usado**. Ele flutua quando está tranquilo e treme quando o contexto está para estourar.

![Prévia das teclas](docs/preview.gif)

<sub>Prévia renderizada com o mesmo código do plugin (`node tools/preview.mjs`), não é uma foto do aparelho.</sub>

| Contexto usado | Humor |
|---|---|
| até 60% | verde, flutuando |
| 60–80% | amarelo, olho meio fechado |
| 80–92% | laranja, gota de suor, flutuando rápido |
| acima de 92% | vermelho, olhos X, tremendo |
| sem dado ainda | cinza, dormindo com "z Z" subindo |

Cada tecla leva um selo da IA: `CC` (Claude Code), `GH` (Copilot CLI), `AG` (Antigravity CLI).

## Como funciona

```
Claude Code ──statusLine──► tap.mjs ─┐
Antigravity ──hook "title"► tap.mjs ─┼─► ~/.claude/ctxmon/*.json ─┐
Copilot CLI ── (lido direto do disco)┘                            ├─► plugin ─► teclas do D200
                  ~/.copilot/session-state/<id>/events.jsonl ─────┘
```

- **`tap/tap.mjs`** recebe o JSON que a IA envia a cada atualização e grava `{pid, projeto, % de contexto, IA}` em `~/.claude/ctxmon/`. O PID do processo da IA serve para detectar janelas fechadas: se o processo morreu, o arquivo é apagado.
- **O plugin** (`com.thaina.ctxmon.ulanziPlugin`) lê essa pasta a cada 2 s. A N-ésima tecla, contando por linha e depois por coluna, mostra a N-ésima janela mais antiga. Para cada estado novo ele gera um GIF animado (SVG → `sips` → montagem do GIF em Node puro) e o D200 toca a animação sozinho.
- **Copilot CLI** não precisa de hook: o plugin acha a janela viva pelo arquivo `inuse.<pid>.lock` da sessão e calcula `(input + cache_read + cache_write) / 200.000` no último `session.usage_record`.

Tudo é local: o projeto não faz nenhuma chamada de rede depois de instalado e não lê o conteúdo das conversas, só o JSON de status e contadores de tokens.

## Requisitos

- macOS (usa o `sips` para renderizar os quadros)
- Ulanzi Studio ≥ 3.0.11 e um Ulanzi D200
- Node.js ≥ 18, npm e git

## Instalação

```bash
git clone <este-repositorio> ctxmon-deck && cd ctxmon-deck
./install.sh
```

O script baixa o SDK oficial da Ulanzi ([plugin-common-node](https://github.com/UlanziTechnology/plugin-common-node), Apache-2.0), instala a dependência (`ws`) e cria um link do plugin em `~/Library/Application Support/Ulanzi/UlanziDeck/Plugins/`. **Ele não mexe na configuração das suas IAs.**

Depois, feche e abra o Ulanzi Studio e arraste a ação **"Janela do Claude"** (categoria *Claude Code*) para as teclas. Coloque uma tecla por janela que quiser acompanhar.

## Hooks

Troque `/caminho/para` pelo caminho do seu clone.

### Claude Code

Em `~/.claude/settings.json`, faça o `statusLine` repassar o JSON ao coletor:

```json
{
  "statusLine": {
    "type": "command",
    "command": "I=$(cat); printf '%s' \"$I\" | node /caminho/para/ctxmon-deck/tap/tap.mjs $PPID >/dev/null 2>&1; printf '%s' \"$I\" | SEU_STATUSLINE_ATUAL"
  }
}
```

Se você não tem statusline, use só a primeira parte e imprima o que quiser no final.

### Antigravity CLI (experimental)

Em `~/.gemini/antigravity-cli/settings.json`, o comando `title` recebe o mesmo formato de JSON do Claude Code:

```json
{ "title": { "type": "command", "command": "node /caminho/para/ctxmon-deck/tap/tap.mjs $PPID agy >/dev/null 2>&1" } }
```

> Validado com payload simulado, não com uma sessão real do `agy`. O hook só vale para janelas abertas depois de configurado. Se você já usa esse comando para outra coisa, encadeie os dois lendo o stdin uma única vez.

### Copilot CLI

Nada a configurar.

## Limitações

- "Janela aberta" é inferida pelo PID. Uma janela parada mostra o último valor, e uma janela nova só aparece depois da primeira atualização de status.
- O limite do Copilot (200.000 tokens) está fixo em `plugin/sessions.js`. Ajuste se usar outro modelo.
- A ordem das teclas segue o PID, não o nome do projeto.
- O formato exato do GIF aceito pelo D200 (base64 puro) foi seguido da documentação da Ulanzi; se a tecla ficar parada, abra uma issue com a versão do Studio.

## Licença

MIT. O SDK `plugin-common-node` é da Ulanzi (Apache-2.0) e é baixado na instalação, não distribuído aqui.
