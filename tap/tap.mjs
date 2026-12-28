#!/usr/bin/env node
// Lê o JSON do statusLine do Claude Code (stdin) e grava o estado da sessão em
// ~/.claude/ctxmon/<session_id>.json. argv[2] = pid do processo da IA ($PPID do hook), argv[3] = ai (claude|agy).
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const pid = Number(process.argv[2]);
  const ai = process.argv[3] || 'claude';
  const sid = ai === 'claude' ? String(input.session_id || '').replace(/[^A-Za-z0-9_-]/g, '') : `${ai}-${pid}`;
  if (!sid || !Number.isInteger(pid) || pid <= 1) process.exit(0);
  const dir = join(homedir(), '.claude', 'ctxmon');
  mkdirSync(dir, { recursive: true });
  const pct = input.context_window?.used_percentage;
  const state = {
    sid, pid, ai,
    cwd: input.workspace?.current_dir || input.cwd || '',
    model: input.model?.display_name || '',
    pct: typeof pct === 'number' ? pct : null,
    ts: Date.now(),
  };
  const tmp = join(dir, `.${sid}.tmp`);
  writeFileSync(tmp, JSON.stringify(state));
  renameSync(tmp, join(dir, `${sid}.json`));
} catch { /* nunca atrapalhar o statusLine */ }
