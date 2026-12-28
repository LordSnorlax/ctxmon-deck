#!/usr/bin/env node
// Hook do Claude Code (UserPromptSubmit, PreToolUse, PostToolUse, Notification, Stop): grava o estado da
// janela em ~/.claude/ctxmon/state/<session_id>.json. argv[2] = pid do processo da IA ($PPID do hook).
//   working = rodando prompt/ferramenta · waiting = pedindo permissão · idle = terminou
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export function stateFor(input) {
  switch (input.hook_event_name) {
    case 'UserPromptSubmit':
    case 'PreToolUse':
    case 'PostToolUse':
      return 'working';
    case 'Stop':
      return 'idle';
    case 'Notification': {
      const permission = input.notification_type
        ? input.notification_type === 'permission_prompt'
        : /permission|permiss/i.test(input.message || '');
      return permission ? 'waiting' : 'idle';
    }
    default:
      return null;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'));
    const sid = String(input.session_id || '').replace(/[^A-Za-z0-9_-]/g, '');
    const state = stateFor(input);
    if (sid && state) {
      const dir = join(homedir(), '.claude', 'ctxmon', 'state');
      mkdirSync(dir, { recursive: true });
      const tmp = join(dir, `.${sid}.tmp`);
      writeFileSync(tmp, JSON.stringify({ state, ts: Date.now() }));
      renameSync(tmp, join(dir, `${sid}.json`));
    }
  } catch { /* nunca atrapalhar o Claude Code */ }
}
