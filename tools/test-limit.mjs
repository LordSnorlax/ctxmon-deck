// Testa a máquina de estados dormindo/acordou. Uso: node tools/test-limit.mjs
import assert from 'node:assert/strict';
import { stepLimit, latestLimits, claudeBlock, untilLabel, WAKE_MS } from '../com.thaina.ctxmon.ulanziPlugin/plugin/limit.js';

const T = 1_000_000_000_000, H = 3_600_000;
const snap = (ts, five, seven = { pct: 10, resetsAt: T + 99 * H }) => ({ ts, five, seven });
// Adaptador: o bloqueio do Claude sai do snapshot; seenTs = ts da leitura.
const step = (st, sn, now) => stepLimit(st, claudeBlock(sn, now), sn?.ts ?? null, now);
const full = (until) => ({ pct: 100, resetsAt: until });
let st = { mode: 'ok' }, r;

r = step(st, snap(T, { pct: 40, resetsAt: T + H }), T); assert.equal(r.state.mode, 'ok'); assert.equal(r.woke, false);
r = step(r.state, snap(T + 1, full(T + 2 * H)), T + 1); assert.equal(r.state.mode, 'asleep'); assert.equal(r.state.win, '5h');
st = r.state;
r = step(st, null, T + H); assert.equal(r.state.mode, 'asleep', 'sem sessão viva continua dormindo até o reset');
assert.equal(r.woke, false);
r = step(st, null, T + 2 * H); assert.equal(r.state.mode, 'awake'); assert.equal(r.woke, true, 'acorda na hora do reset');
const awake = r.state;
r = step(awake, null, T + 2 * H + 1000); assert.equal(r.state.mode, 'awake'); assert.equal(r.woke, false, 'só avisa uma vez');
r = step(awake, null, T + 2 * H + WAKE_MS + 1); assert.equal(r.state.mode, 'ok');
// leitura nova abaixo de 100% antes do reset previsto também acorda
r = step(st, snap(T + 5, { pct: 3, resetsAt: T + 7 * H }), T + 10); assert.equal(r.woke, true);
// semanal bloqueado vence o de 5h (demora mais)
r = step({ mode: 'ok' }, snap(T, full(T + H), full(T + 50 * H)), T); assert.equal(r.state.win, '7d');
// resets_at no passado com pct 100 (arquivo velho) não dorme
r = step({ mode: 'ok' }, snap(T, full(T - H)), T); assert.equal(r.state.mode, 'ok');
// latestLimits pega só Claude, o mais novo
assert.equal(latestLimits([{ ai: 'claude', ts: 1, limits: { a: 1 } }, { ai: 'copilot', ts: 9 }, { ai: 'claude', ts: 5, limits: { a: 2 } }]).a, 2);
assert.equal(latestLimits([{ ai: 'claude', ts: 1, limits: null }]), null);
assert.match(untilLabel(T + 2 * H, T), /^volta \d\d:\d\d$|^volta \w+ \d\d:\d\d$/);

// --- Antigravity: linha real do log → horário de volta (conferido com o "Resets 3:56 PM" da tela)
import { agyUntil, copilotMarks, copilotBlock } from '../com.thaina.ctxmon.ulanziPlugin/plugin/quota.js';
const now = new Date(2026, 11, 28, 12, 0, 0).getTime();
const l1 = 'E1228 11:08:38.546757    2767 errorreport.go:271] agent executor error: generating and executing: transport error (ResourceExhausted, HTTP 429): Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 4h47m51s.: RESOURCE_EXHAUSTED (code 429): Individual quota reached. Resets in 4h47m51s.';
const l2 = 'E1228 11:55:37.928496    5734 errorreport.go:271] transport error (ResourceExhausted, HTTP 429): Individual quota reached. Resets in 4h0m52s.: RESOURCE_EXHAUSTED';
assert.equal(agyUntil(l1, now), new Date(2026, 11, 28, 15, 56, 29).getTime());
assert.equal(agyUntil(`${l1}\n${l2}`, now), new Date(2026, 11, 28, 15, 56, 29).getTime());
assert.equal(agyUntil('I1228 11:00:00.1 server.go] nada a ver', now), null);
assert.equal(agyUntil('E1228 11:00:00.1 x] RESOURCE_EXHAUSTED sem duracao', now), null);
// virada de ano: erro em 31/12 lido em 01/01
assert.equal(agyUntil('E1231 23:00:00.0 x] ResourceExhausted Resets in 2h0m0s.', new Date(2027, 0, 1, 0, 30).getTime()), new Date(2027, 0, 1, 1, 0, 0).getTime());

// --- Copilot: errorOccurred/quota_exceeded sem chamada OK depois → dorme até a virada do mês (UTC)
const err = JSON.stringify({ type: 'hook.start', data: { hookType: 'errorOccurred', input: { error: { message: '{"code":"quota_exceeded"}' }, timestamp: Date.UTC(2026, 11, 21, 17, 47) } } });
const okAfter = JSON.stringify({ type: 'session.usage_record', timestamp: '2026-12-22T10:00:00.000Z' });
const okBefore = JSON.stringify({ type: 'session.usage_record', timestamp: '2026-12-21T17:46:41.676Z' });
let mk = copilotMarks(`${okBefore}\n${err}`);
assert.deepEqual(copilotBlock(mk, Date.UTC(2026, 11, 28)), { until: Date.UTC(2027, 0, 1), win: 'mês' });
assert.equal(copilotBlock(copilotMarks(`${err}\n${okAfter}`), Date.UTC(2026, 11, 28)), null, 'chamada OK depois do erro = voltou');
assert.equal(copilotBlock(mk, Date.UTC(2027, 0, 2)), null, 'virou o mês');
assert.equal(copilotBlock(copilotMarks('lixo\n{"type":"x"}'), 1), null);
assert.equal(untilLabel(Date.UTC(2027, 0, 1, 3), Date.UTC(2026, 11, 28), true), 'volta 01/01');
console.log('ok');
