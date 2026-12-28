import { readdirSync, readFileSync, unlinkSync, openSync, readSync, closeSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, basename } from 'node:path';

const CLAUDE_DIR = join(homedir(), '.claude', 'ctxmon');
const COPILOT_DIR = join(homedir(), '.copilot', 'session-state');
const COPILOT_LIMIT = 200000;
// Um "working" sem nenhum sinal novo por tanto tempo vira "idle": o Esc interrompe sem disparar o Stop.
const WORKING_STALE_MS = 120_000;

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

// Estado gravado pelo hook (working | waiting | idle) e quando mudou. Sem hook instalado, devolve null
// e o visual não muda.
function hookState(sid, tapTs, now = Date.now()) {
  let h;
  try { h = JSON.parse(readFileSync(join(CLAUDE_DIR, 'state', `${sid}.json`), 'utf8')); } catch { return null; }
  const stalled = h.state === 'working' && now - Math.max(h.ts, tapTs || 0) > WORKING_STALE_MS;
  return { state: stalled ? 'idle' : h.state, ts: h.ts, stalled };
}

// Claude Code: um arquivo por session_id gravado pelo tap do statusLine. Uma entrada por
// processo vivo (/clear troca o session_id mas mantém o pid).
function claudeSessions() {
  let files;
  try { files = readdirSync(CLAUDE_DIR).filter((f) => f.endsWith('.json')); } catch { return []; }
  const byPid = new Map();
  for (const f of files) {
    const path = join(CLAUDE_DIR, f);
    let s;
    try { s = JSON.parse(readFileSync(path, 'utf8')); } catch { continue; }
    if (!alive(s.pid)) { try { unlinkSync(path); } catch {} continue; }
    const prev = byPid.get(s.pid);
    if (!prev || s.ts > prev.ts) {
      if (prev) { try { unlinkSync(join(CLAUDE_DIR, `${prev.sid}.json`)); } catch {} }
      byPid.set(s.pid, s);
    }
  }
  return [...byPid.values()].map((s) => {
    const hook = hookState(s.sid, s.ts);
    return {
      ai: s.ai || 'claude', pid: s.pid, name: basename(s.cwd || '') || '?', pct: s.pct, ts: s.ts,
      limits: s.limits || null, cost: s.cost ?? null, orcaHandle: s.orcaHandle || null,
      state: hook?.state ?? null, stalled: !!hook?.stalled, lastTs: Math.max(s.ts, hook?.ts || 0),
    };
  });
}

export function tail(path, bytes) {
  const size = statSync(path).size;
  const fd = openSync(path, 'r');
  try {
    const len = Math.min(size, bytes);
    const buf = Buffer.alloc(len);
    readSync(fd, buf, 0, len, size - len);
    return buf.toString('utf8');
  } finally { closeSync(fd); }
}

// Contexto do Copilot CLI = prompt da última chamada (input + cache_read + cache_write) / limite.
export function copilotPct(eventsPath) {
  let chunk;
  try { chunk = tail(eventsPath, 600_000); } catch { return null; }
  const lines = chunk.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"type":"session.usage_record"')) continue;
    try {
      const details = JSON.parse(lines[i]).data.usage.copilotUsage.tokenDetails;
      const used = details
        .filter((d) => ['input', 'cache_read', 'cache_write', 'cache_write_1h'].includes(d.tokenType))
        .reduce((n, d) => n + d.tokenCount, 0);
      return Math.min(100, (used / COPILOT_LIMIT) * 100);
    } catch { /* linha cortada no início do chunk */ }
  }
  return null;
}

// Copilot CLI: janela aberta = pasta de sessão com inuse.<pid>.lock de um pid vivo.
function copilotSessions() {
  let dirs;
  try { dirs = readdirSync(COPILOT_DIR); } catch { return []; }
  const out = [];
  for (const id of dirs) {
    const dir = join(COPILOT_DIR, id);
    let lock;
    try { lock = readdirSync(dir).find((f) => /^inuse\.\d+\.lock$/.test(f)); } catch { continue; }
    if (!lock) continue;
    const pid = Number(lock.split('.')[1]);
    if (!alive(pid)) continue;
    let cwd = '';
    try { cwd = (readFileSync(join(dir, 'workspace.yaml'), 'utf8').match(/^cwd:\s*(.+)$/m) || [])[1] || ''; } catch {}
    const events = join(dir, 'events.jsonl');
    let lastTs = null;
    try { lastTs = statSync(events).mtimeMs; } catch {}
    out.push({ ai: 'copilot', pid, name: basename(cwd.trim()) || '~', pct: copilotPct(events), cost: null, orcaHandle: null, state: null, lastTs });
  }
  return out;
}

export function readSessions() {
  return [...claudeSessions(), ...copilotSessions()].sort((a, b) => a.pid - b.pid);
}
