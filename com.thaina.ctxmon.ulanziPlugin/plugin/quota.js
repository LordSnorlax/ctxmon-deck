// Detecta "cota estourada" de cada IA a partir do que ela grava localmente.
//  - Claude:      rate_limits do statusLine (via tap) → ver limit.js
//  - Antigravity: log do CLI, linha "RESOURCE_EXHAUSTED ... Resets in 4h47m51s" → horário exato de volta
//  - Copilot:     evento errorOccurred "quota_exceeded" nos events.jsonl; sem horário, assume virada do mês (UTC)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { claudeBlock, latestLimits } from './limit.js';
import { tail } from './sessions.js';

const AGY_LOG_DIR = join(homedir(), '.gemini', 'antigravity-cli', 'log');
const COPILOT_DIR = join(homedir(), '.copilot', 'session-state');
const SCAN_MS = 10_000;          // lê os arquivos no máximo a cada 10s
const AGY_DAYS = 8, COPILOT_DAYS = 35;
const DAY = 86_400_000;

// Linha do log: "E1228 11:08:38.546757 ... RESOURCE_EXHAUSTED ... Resets in 4h47m51s". Hora local, sem ano.
const AGY_RE = /^E(\d\d)(\d\d) (\d\d):(\d\d):(\d\d)[\d.]* .*?(?:RESOURCE_EXHAUSTED|ResourceExhausted).*?Resets in (?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/;

// Maior horário de volta (ms) entre as linhas de cota do texto, ou null.
export function agyUntil(text, now) {
  let best = null;
  for (const line of text.split('\n')) {
    if (!line.includes('Resets in')) continue;
    const m = AGY_RE.exec(line);
    if (!m || !(m[6] || m[7] || m[8])) continue;
    const [mo, d, hh, mi, ss, h, mn, sc] = [m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8]].map((x) => Number(x || 0));
    let at = new Date(new Date(now).getFullYear(), mo - 1, d, hh, mi, ss).getTime();
    if (at > now + DAY) at = new Date(new Date(now).getFullYear() - 1, mo - 1, d, hh, mi, ss).getTime(); // virada de ano
    const until = at + ((h * 60 + mn) * 60 + sc) * 1000;
    if (best == null || until > best) best = until;
  }
  return best;
}

// Copilot: instante do último erro de cota e da última chamada bem-sucedida (session.usage_record).
export function copilotMarks(text) {
  let err = 0, ok = 0;
  for (const line of text.split('\n')) {
    try {
      if (line.includes('quota_exceeded') && line.includes('errorOccurred')) {
        err = Math.max(err, JSON.parse(line).data.input.timestamp || 0);
      } else if (line.startsWith('{"type":"session.usage_record"')) {
        ok = Math.max(ok, Date.parse(JSON.parse(line).timestamp) || 0);
      }
    } catch { /* linha cortada no início do chunk */ }
  }
  return { err, ok };
}

// Cota mensal: volta na virada do mês (UTC) seguinte ao erro, ou antes se uma chamada voltar a funcionar.
export function copilotBlock({ err, ok }, now) {
  if (!err || ok > err) return null;
  const e = new Date(err);
  const until = Date.UTC(e.getUTCFullYear(), e.getUTCMonth() + 1, 1);
  return until > now ? { until, win: 'mês' } : null;
}

const cache = new Map();   // arquivo -> { sig, value }
function cached(path, compute) {
  const st = statSync(path), sig = `${st.size}:${st.mtimeMs}`;
  const hit = cache.get(path);
  if (hit && hit.sig === sig) return hit.value;
  const value = compute();
  cache.set(path, { sig, value });
  return value;
}

function agyBlock(now) {
  let names;
  try { names = readdirSync(AGY_LOG_DIR); } catch { return null; }
  let best = null;
  for (const f of names) {
    const m = /^cli-(\d{4})(\d\d)(\d\d)_/.exec(f);
    if (!m || now - new Date(+m[1], +m[2] - 1, +m[3]).getTime() > AGY_DAYS * DAY) continue;
    try {
      const u = cached(join(AGY_LOG_DIR, f), () => agyUntil(readFileSync(join(AGY_LOG_DIR, f), 'utf8'), now));
      if (u != null && (best == null || u > best)) best = u;
    } catch { /* arquivo sumiu */ }
  }
  return best != null && best > now ? { until: best, win: 'quota' } : null;
}

function copilotState(now) {
  let dirs;
  try { dirs = readdirSync(COPILOT_DIR); } catch { return { err: 0, ok: 0 }; }
  const all = { err: 0, ok: 0 };
  for (const id of dirs) {
    const path = join(COPILOT_DIR, id, 'events.jsonl');
    try {
      if (now - statSync(path).mtimeMs > COPILOT_DAYS * DAY) continue;
      const m = cached(path, () => copilotMarks(tail(path, 600_000)));
      all.err = Math.max(all.err, m.err); all.ok = Math.max(all.ok, m.ok);
    } catch { /* sem events.jsonl */ }
  }
  return all;
}

let last = { at: 0, agy: null, copilot: null };
// { claude|agy|copilot: { block: { until, win } | null, seenTs } }
export function readBlocks(sessions, now) {
  if (now - last.at >= SCAN_MS) {
    const cp = copilotState(now);
    last = { at: now, agy: agyBlock(now), copilot: { block: copilotBlock(cp, now), seenTs: cp.ok || null } };
  }
  const snap = latestLimits(sessions);
  return {
    claude: { block: claudeBlock(snap, now), seenTs: snap?.ts ?? null },
    agy: { block: last.agy && last.agy.until > now ? last.agy : null, seenTs: null },
    copilot: last.copilot,
  };
}
