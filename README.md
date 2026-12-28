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

## Aviso de cota: dormindo e "voltou!"

Quando a **cota da conta** de uma IA estoura, os bichinhos daquela IA dormem e mostram a hora em que o token volta (`volta 15:56`, `volta qui 05:00` ou `volta 01/01`). Na hora da volta eles ficam verdes, pulam com "voltou!" por 20 s e o macOS mostra uma notificação com som. A cota é da conta, não da janela: estourou uma IA, dormem todas as janelas dela, e as outras IAs seguem normais.

| IA | De onde vem | Quando acorda |
|---|---|---|
| Claude Code | `rate_limits` do statusLine (janelas de 5 h e 7 dias em 100%) | no `resets_at` informado |
| Antigravity | linha `RESOURCE_EXHAUSTED ... Resets in 4h47m51s` do log do CLI (`~/.gemini/antigravity-cli/log/`) | horário da linha + duração, igual ao "Resets 3:56 PM" da tela |
| Copilot CLI | evento `errorOccurred` com `quota_exceeded` em `events.jsonl` | na virada do mês (UTC), ou antes, se uma chamada voltar a funcionar |

A máquina de estados é pura e tem testes: `node tools/test-limit.mjs`. Se não houver nenhuma janela aberta da IA, não há bichinho para dormir, mas a notificação de volta sai do mesmo jeito.

## Como funciona

```
Claude Code ──statusLine──► tap.mjs ─┐
Antigravity ──hook "title"► tap.mjs ─┼─► ~/.claude/ctxmon/*.json ─┐
Copilot CLI ── (lido direto do disco)┘                            ├─► plugin ─► teclas do D200
                  ~/.copilot/session-state/<id>/events.jsonl ─────┘
```

- **`tap/tap.mjs`** recebe o JSON que a IA envia a cada atualização e grava `{pid, projeto, % de contexto, IA}` em `~/.claude/ctxmon/`. O PID do processo da IA serve para detectar janelas fechadas: se o processo morreu, o arquivo é apagado.
- **O plugin** (`com.thaina.ctxmon.ulanziPlugin`) lê essa pasta a cada 2 s. A N-ésima tecla, contando por linha e depois por coluna, mostra a N-ésima janela mais antiga. Para cada estado novo ele gera um GIF animado (SVG → `sips` → montagem do GIF em Node puro) e o D200 toca a animação sozinho.
- **Cota:** `plugin/quota.js` lê, no máximo a cada 10 s e com cache por tamanho/data do arquivo, o log do Antigravity e os eventos do Copilot; `plugin/limit.js` decide dormindo, acordou e o texto da volta.
- **Copilot CLI** não precisa de hook: o plugin acha a janela viva pelo arquivo `inuse.<pid>.lock` da sessão e calcula `(input + cache_read + cache_write) / 200.000` no último `session.usage_record`.

Tudo é local: o projeto não faz nenhuma chamada de rede depois de instalado e não lê o conteúdo das conversas, só o JSON de status e contadores de tokens.

## Requisitos

- macOS (renderiza os quadros com o `sips`) ou Windows 10+ (renderiza com `@resvg/resvg-js` + `gifenc`, instalados pelo `npm`)
- Ulanzi Studio ≥ 3.0.11 e um Ulanzi D200
- Node.js ≥ 18, npm e git

## Instalação

```bash
git clone <este-repositorio> ctxmon-deck && cd ctxmon-deck
./install.sh
```

No **Windows**, em PowerShell: `.\install.ps1` (cria uma *junction* em `%APPDATA%\Ulanzi\UlanziDeck\Plugins\`; defina `ULANZI_PLUGINS_DIR` se o Studio estiver em outro lugar). Veja as diferenças em [Windows](#windows).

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

**Estado da janela (opcional):** para o bichinho mostrar "pensando" (reticências) e "esperando você" (`!` + moldura âmbar), registre o `hook.mjs` nestes eventos. Sem isso, o visual continua só com a % de contexto.

```json
{
  "hooks": {
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "node /caminho/para/ctxmon-deck/tap/hook.mjs", "timeout": 5 }] }],
    "PreToolUse":       [{ "hooks": [{ "type": "command", "command": "node /caminho/para/ctxmon-deck/tap/hook.mjs", "timeout": 5 }] }],
    "PostToolUse":      [{ "hooks": [{ "type": "command", "command": "node /caminho/para/ctxmon-deck/tap/hook.mjs", "timeout": 5 }] }],
    "Notification":     [{ "hooks": [{ "type": "command", "command": "node /caminho/para/ctxmon-deck/tap/hook.mjs", "timeout": 5 }] }],
    "Stop":             [{ "hooks": [{ "type": "command", "command": "node /caminho/para/ctxmon-deck/tap/hook.mjs", "timeout": 5 }] }]
  }
}
```

**Janela parada:** sem atividade há 30 minutos (e sem estar trabalhando ou esperando você), o bichinho fica cinza e de olho fechado.

**Toque na tecla:**
- **Curto:** traz a janela daquela sessão para a frente. Funciona no terminal Orca, via `orca terminal switch` (o `tap` grava o `ORCA_TERMINAL_HANDLE` da sessão). Fora do Orca a tecla pisca o alerta do Studio.
- **Longo (500 ms):** alterna a % de contexto com o custo da sessão em dólar (só Claude Code, que informa o custo no `statusLine`; Copilot e Antigravity ficam só na %).

**Sessão longa terminou:** quando uma janela do Claude Code passa 3 minutos ou mais trabalhando e termina, chega um aviso do macOS (com som) e a tecla festeja "pronto!" por 10 segundos.

**Bichinho do dia:** arraste a ação "Bichinho do dia" para uma tecla livre. Cada turno que ficou 1 minuto ou mais trabalhando conta como uma tarefa; o bichinho evolui com 3, 6, 10 e 15 tarefas no dia (antenas, coroa, brilho) e zera na virada do dia. Interromper com Esc não conta. O contador fica em `~/.claude/ctxmon/stats/day.json`. Só o Claude Code informa o estado, então Copilot e Antigravity não entram na conta.

Acima de 85% de contexto a tecla fica "empanturrada" e a moldura pisca, avisando que é hora de compactar ou limpar.

### Antigravity CLI (experimental)

Em `~/.gemini/antigravity-cli/settings.json`, o comando `title` recebe o mesmo formato de JSON do Claude Code:

```json
{ "title": { "type": "command", "command": "node /caminho/para/ctxmon-deck/tap/tap.mjs $PPID agy >/dev/null 2>&1" } }
```

> Validado com payload simulado, não com uma sessão real do `agy`. O `agy` só lê o `settings.json` ao abrir: uma janela já aberta antes de configurar o hook nunca vai mostrar o contexto; feche e abra de novo. Se você já usa esse comando para outra coisa, encadeie os dois lendo o stdin uma única vez.

### Copilot CLI

Nada a configurar.

## Windows

O código é o mesmo; o que muda por sistema fica isolado:

| O quê | macOS | Windows |
|---|---|---|
| Imagem da tecla | `sips` | `@resvg/resvg-js` + `gifenc` (fonte Arial do sistema) |
| Aviso com som | `osascript` | PowerShell (`NotifyIcon` + som do sistema), texto passado por variável de ambiente |
| PID da janela da IA | `$PPID` do hook | `tap` sobe a árvore de processos (PowerShell) no 1º disparo da sessão e guarda o pid |
| Focar a janela | `orca terminal switch` | idem, se o `orca` estiver no `PATH` (ou em `CTXMON_ORCA_BIN`); senão a tecla pisca o alerta |
| Instalar | `install.sh` (symlink) | `install.ps1` (junction) |

No Windows o Claude Code roda os comandos de `statusLine` e hooks pelo Git Bash, então os blocos da seção [Hooks](#hooks) valem como estão; use caminhos com `/` (`C:/Users/voce/ctxmon-deck/tap/tap.mjs`). Antigravity (experimental) não é suportado no Windows.

> A versão Windows foi escrita e testada só na parte que independe do sistema (imagens, comandos de aviso, escolha do PID). Instalação, aviso do sistema e foco da janela precisam ser conferidos numa máquina Windows.

## Limitações

- "Janela aberta" é inferida pelo PID. Uma janela parada mostra o último valor, e uma janela nova só aparece depois da primeira atualização de status.
- O Copilot não grava a data de reset da cota mensal: assumo a virada do mês em UTC (no Brasil, 21 h do último dia). Se a sua cota voltar em outra data, ajuste `copilotBlock` em `plugin/quota.js`.
- Cota do Claude só é lida de sessões abertas depois do `tap` configurado; sem nenhuma sessão viva, o bichinho dorme até o `resets_at` já conhecido e acorda ali.
- O limite do Copilot (200.000 tokens) está fixo em `plugin/sessions.js`. Ajuste se usar outro modelo.
- A ordem das teclas segue o PID, não o nome do projeto.
- O formato exato do GIF aceito pelo D200 (base64 puro) foi seguido da documentação da Ulanzi; se a tecla ficar parada, abra uma issue com a versão do Studio.

## Licença

MIT. O SDK `plugin-common-node` é da Ulanzi (Apache-2.0) e é baixado na instalação, não distribuído aqui.
