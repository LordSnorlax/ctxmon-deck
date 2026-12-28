import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const TASK_MIN_MS = 60_000;   // um turno com pelo menos isso trabalhando conta como tarefa
export const LONG_MS = 180_000;      // a partir disso, avisa com som e animação
// Tarefas do dia necessárias para cada nível do bichinho (nível = último limite alcançado).
export const LEVELS = [0, 3, 6, 10, 15];

export const levelFor = (tasks) => LEVELS.reduce((lv, min, i) => (tasks >= min ? i : lv), 0);
// Progresso (0..1) até o próximo nível; no nível máximo, barra cheia.
export function levelProgress(tasks) {
  const lv = levelFor(tasks);
  if (lv === LEVELS.length - 1) return 1;
  return (tasks - LEVELS[lv]) / (LEVELS[lv + 1] - LEVELS[lv]);
}

// Detecta turnos que terminaram. `track` guarda pid -> quando começou a trabalhar. Só Claude Code tem o estado.
// `waiting` (pedindo permissão) continua o mesmo turno. Fim por timeout (`stalled`, ex. Esc) não conta.
export function trackWork(track, sessions, now) {
  const next = new Map();
  const completed = [];
  for (const s of sessions) {
    if (s.ai !== 'claude') continue;
    const started = track.get(s.pid);
    if (s.state === 'working' || s.state === 'waiting') next.set(s.pid, started ?? now);
    else if (started != null && !s.stalled && now - started >= TASK_MIN_MS) completed.push({ pid: s.pid, name: s.name, ms: now - started });
  }
  return { track: next, completed };
}

// Contador de tarefas do dia, em ~/.claude/ctxmon/stats (subpasta: o leitor de sessões só olha *.json na raiz).
const DAY_FILE = join(homedir(), '.claude', 'ctxmon', 'stats', 'day.json');
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function loadDay(date = today(), path = DAY_FILE) {
  try {
    const d = JSON.parse(readFileSync(path, 'utf8'));
    if (d.date === date && Number.isInteger(d.tasks) && d.tasks >= 0) return d;
  } catch { /* sem arquivo ou ilegível: começa o dia zerado */ }
  return { date, tasks: 0 };
}

export function saveDay(day, path = DAY_FILE) {
  try {
    mkdirSync(join(path, '..'), { recursive: true });
    const tmp = `${path}.tmp`;
    writeFileSync(tmp, JSON.stringify(day));
    renameSync(tmp, path);
  } catch { /* contador é só visual: nunca derrubar o plugin */ }
}
