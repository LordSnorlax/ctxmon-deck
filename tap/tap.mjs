#!/usr/bin/env node
// Lê o JSON do statusLine do Claude Code (stdin) e grava o estado da sessão em
// ~/.claude/ctxmon/<session_id>.json. argv[2] = pid do processo da IA ($PPID do hook), argv[3] = ai (claude|agy).
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { windowsAiPid } from './pid.mjs';

// pid já gravado para a sessão, se o processo ainda estiver vivo.
function readKnownPid(path) {
  try {
    const { pid } = JSON.parse(readFileSync(path, 'utf8'));
    process.kill(pid, 0);
    return pid;
  } catch { return null; }
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const ai = process.argv[3] || 'claude';
  const dir = join(homedir(), '.claude', 'ctxmon');
  mkdirSync(dir, { recursive: true });
  const isWin = process.platform === 'win32';
  // macOS/Linux: o hook passa $PPID. Windows: o $PPID do Git Bash não vale, então acha a IA pela árvore de
  // processos (só no 1º disparo da sessão: depois reaproveita o pid que já está gravado e vivo).
  let pid = Number(process.argv[2]);
  if (isWin) {
    if (ai !== 'claude') process.exit(0); // Antigravity (experimental) não é suportado no Windows
    const known = readKnownPid(join(dir, `${String(input.session_id || '').replace(/[^A-Za-z0-9_-]/g, '')}.json`));
    pid = known ?? windowsAiPid();
  }
  const sid = ai === 'claude' ? String(input.session_id || '').replace(/[^A-Za-z0-9_-]/g, '') : `${ai}-${pid}`;
  if (!sid || !Number.isInteger(pid) || pid <= 1) process.exit(0);
  const pct = input.context_window?.used_percentage;
  // Limites da assinatura (5h / 7 dias): resets_at vem em segundos; guardamos em ms.
  const win = (w) => (w && typeof w.used_percentage === 'number'
    ? { pct: w.used_percentage, resetsAt: typeof w.resets_at === 'number' ? w.resets_at * 1000 : null }
    : null);
  const rl = input.rate_limits;
  const state = {
    sid, pid, ai,
    cwd: input.workspace?.current_dir || input.cwd || '',
    model: input.model?.display_name || '',
    orcaHandle: process.env.ORCA_TERMINAL_HANDLE || null,
    pct: typeof pct === 'number' ? pct : null,
    cost: typeof input.cost?.total_cost_usd === 'number' ? input.cost.total_cost_usd : null,
    limits: rl ? { five: win(rl.five_hour), seven: win(rl.seven_day) } : null,
    ts: Date.now(),
  };
  const tmp = join(dir, `.${sid}.tmp`);
  writeFileSync(tmp, JSON.stringify(state));
  renameSync(tmp, join(dir, `${sid}.json`));
} catch { /* nunca atrapalhar o statusLine */ }
