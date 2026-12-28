// Uso: node tools/test-stats.mjs
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { trackWork, levelFor, levelProgress, loadDay, saveDay, TASK_MIN_MS, LONG_MS } from '../com.thaina.ctxmon.ulanziPlugin/plugin/stats.js';

const S = (state, extra = {}) => ({ ai: 'claude', pid: 1, name: 'app', state, stalled: false, ...extra });
const T = 1_000_000;
let tr = new Map(), r;
r = trackWork(tr, [S('working')], T); assert.equal(r.completed.length, 0); tr = r.track;
r = trackWork(tr, [S('waiting')], T + 30_000); assert.equal(r.completed.length, 0, 'waiting continua o turno'); tr = r.track;
r = trackWork(tr, [S('working')], T + 40_000); tr = r.track;
r = trackWork(tr, [S('idle')], T + 40_000 + LONG_MS);
assert.equal(r.completed.length, 1); assert.equal(r.completed[0].ms, 40_000 + LONG_MS);
assert.equal(r.track.size, 0, 'depois de terminar não rastreia mais');
// turno curto não conta
tr = trackWork(new Map(), [S('working')], T).track;
assert.equal(trackWork(tr, [S('idle')], T + TASK_MIN_MS - 1).completed.length, 0);
assert.equal(trackWork(tr, [S('idle')], T + TASK_MIN_MS).completed.length, 1);
// idle por timeout (Esc) não conta
assert.equal(trackWork(tr, [S('idle', { stalled: true })], T + 9e6).completed.length, 0);
// sessão que sumiu é descartada; outras IAs são ignoradas
assert.equal(trackWork(tr, [], T + 9e6).track.size, 0);
assert.equal(trackWork(new Map(), [S('working', { ai: 'copilot' })], T).track.size, 0);
// duas janelas independentes
r = trackWork(new Map(), [S('working', { pid: 1 }), S('working', { pid: 2 })], T);
r = trackWork(r.track, [S('idle', { pid: 1 }), S('working', { pid: 2 })], T + 120_000);
assert.deepEqual(r.completed.map((c) => c.pid), [1]); assert.deepEqual([...r.track.keys()], [2]);

// níveis
assert.deepEqual([0, 2, 3, 5, 6, 9, 10, 14, 15, 99].map(levelFor), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
assert.equal(levelProgress(0), 0); assert.equal(levelProgress(3), 0); assert.equal(levelProgress(15), 1);
assert.ok(Math.abs(levelProgress(8) - 0.5) < 1e-9);

// contador do dia: persiste, zera na virada do dia, tolera arquivo ruim
const f = join(mkdtempSync(join(tmpdir(), 'ctxmon-')), 'sub', 'day.json');
assert.deepEqual(loadDay('2026-12-28', f), { date: '2026-12-28', tasks: 0 });
saveDay({ date: '2026-12-28', tasks: 4 }, f);
assert.equal(loadDay('2026-12-28', f).tasks, 4);
assert.equal(loadDay('2026-12-29', f).tasks, 0, 'novo dia zera');
console.log('ok');
