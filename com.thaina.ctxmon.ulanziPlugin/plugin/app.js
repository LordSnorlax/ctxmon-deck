import UlanziApi from './plugin-common-node/index.js';
import { execFile } from 'node:child_process';
import { readSessions } from './sessions.js';
import { stepLimit, untilLabel } from './limit.js';
import { readBlocks } from './quota.js';
import { sessionFrames, idleFrames, sleepingFrames, wakeFrames, doneFrames, dayFrames } from './renderer.js';
import { svgsToGifBase64 } from './gif.js';
import { focusSession } from './focus.js';
import { trackWork, levelFor, levelProgress, loadDay, saveDay, today, LONG_MS } from './stats.js';

const PLUGIN_UUID = 'com.thaina.ctxmon.plugin';
const DAY_UUID = `${PLUGIN_UUID}.day`;
const DONE_MS = 10_000;     // quanto tempo a tecla fica festejando depois de uma sessão longa terminar
const POLL_MS = 2000;
const CACHE_MAX = 64;
const LONG_PRESS_MS = 500;
const STALE_MS = 30 * 60_000; // sem atividade por tanto tempo, a janela fica cinza

const $UD = new UlanziApi();
const KEYS = new Map();   // teclas de janela
const DAY_KEYS = new Map(); // teclas do bichinho do dia: context -> assinatura
const DONE = new Map();   // pid -> { until, name } (festa de "pronto!")
let track = new Map();    // pid -> quando começou o turno
let day = loadDay();   // context -> assinatura do último estado enviado
const PRESS = new Map();  // context -> timer do toque longo (existe enquanto a tecla está apertada e ainda não virou longo)
const VIEWS = new Map();  // context -> 'pct' | 'cost' (alterna ao apertar a tecla)
const CACHE = new Map();  // assinatura -> Promise<gif base64>
// Dormindo/acordou da cota de cada IA (a cota é da conta, não da janela).
const LIMITS = { claude: { mode: 'ok' }, agy: { mode: 'ok' }, copilot: { mode: 'ok' } };
const NAMES = { claude: 'Claude', agy: 'Antigravity', copilot: 'Copilot' };

// Aviso do macOS. Título e mensagem vão como argumentos do script (nunca interpolados no AppleScript),
// porque o nome da janela vem do nome de uma pasta. Falha em silêncio se o Studio não tiver permissão.
function notify(title, message) {
  execFile('osascript', ['-e', 'on run {t, m}', '-e', 'display notification m with title t sound name "Glass"', '-e', 'end run', title, message], () => {});
}
const notifyWake = (name) => notify('ctxmon-deck', `O token do ${name} voltou, pode retomar o trabalho.`);

// "col_row" -> ordenação por linha e depois coluna: a N-ésima tecla = a N-ésima janela.
function position(context) {
  const key = $UD.decodeContext(context).key || '';
  const [c, r] = key.split('_').map(Number);
  return (r || 0) * 100 + (c || 0);
}

function gifFor(sig, frames) {
  if (!CACHE.has(sig)) {
    if (CACHE.size >= CACHE_MAX) CACHE.delete(CACHE.keys().next().value);
    CACHE.set(sig, svgsToGifBase64(frames.svgs, frames.delays));
  }
  return CACHE.get(sig);
}

async function push(ctx, sig, frames, keys = KEYS) {
  try {
    const gif = await gifFor(sig, frames);
    if (keys.get(ctx) === sig) $UD.setGifDataIcon(ctx, gif);
  } catch (e) {
    CACHE.delete(sig);
    console.log('[ctxmon] gif falhou', e?.message);
  }
}

// Turnos que terminaram: soma no contador do dia e, se foi longo, avisa e festeja na tecla.
function trackSessions(sessions, now) {
  const r = trackWork(track, sessions, now);
  track = r.track;
  for (const [pid, d] of DONE) if (d.until <= now) DONE.delete(pid);
  if (!r.completed.length) { if (day.date !== today()) { day = loadDay(); renderDay(true); } return; }
  if (day.date !== today()) day = { date: today(), tasks: 0 };
  day = { ...day, tasks: day.tasks + r.completed.length };
  saveDay(day);
  for (const c of r.completed) {
    if (c.ms < LONG_MS) continue;
    DONE.set(c.pid, { until: now + DONE_MS, name: c.name });
    notify('Claude terminou', `${c.name} · ${Math.round(c.ms / 60000)} min`);
  }
  renderDay();
}

function renderDay(force = false) {
  const tasks = day.tasks, level = levelFor(tasks);
  const sig = `day|${tasks}`;
  for (const ctx of DAY_KEYS.keys()) {
    if (!force && DAY_KEYS.get(ctx) === sig) continue;
    DAY_KEYS.set(ctx, sig);
    push(ctx, sig, dayFrames({ tasks, level, progress: levelProgress(tasks) }), DAY_KEYS);
  }
}

function tick(force = false) {
  const sessions = readSessions();
  const now = Date.now();
  const blocks = readBlocks(sessions, now);
  for (const ai of Object.keys(LIMITS)) {
    const step = stepLimit(LIMITS[ai], blocks[ai].block, blocks[ai].seenTs, now);
    LIMITS[ai] = step.state;
    if (step.woke) { notifyWake(NAMES[ai]); force = true; }
  }
  trackSessions(sessions, now);
  const contexts = [...KEYS.keys()].sort((a, b) => position(a) - position(b));
  contexts.forEach((ctx, i) => {
    const s = sessions[i];
    const lim = LIMITS[s?.ai] || { mode: 'ok' };
    const mode = lim.mode;
    const note = mode === 'asleep' ? untilLabel(lim.until, now, lim.win === 'mês') : '';
    const stale = !!s && s.lastTs != null && now - s.lastTs > STALE_MS && s.state !== 'working' && s.state !== 'waiting';
    const view = VIEWS.get(ctx) === 'cost' && s?.cost != null ? 'cost' : 'pct';
    const done = s && DONE.get(s.pid)?.until > now;
    const sig = !s ? 'idle'
      : mode === 'asleep' ? `zzz|${s.ai}|${s.name}|${note}`
      : mode === 'awake' ? `wake|${s.ai}|${s.name}`
      : done ? `done|${s.ai}|${s.name}`
      : `${s.ai}|${s.name}|${s.pct == null ? 'n' : Math.round(s.pct)}|${s.state || ''}|${stale ? 's' : ''}|${view === 'cost' ? Math.round(s.cost * 100) : ''}`;
    if (!force && KEYS.get(ctx) === sig) return;
    KEYS.set(ctx, sig);
    const frames = !s ? idleFrames()
      : mode === 'asleep' ? sleepingFrames({ name: s.name, ai: s.ai, note })
      : mode === 'awake' ? wakeFrames({ name: s.name, ai: s.ai })
      : done ? doneFrames({ name: s.name, ai: s.ai })
      : sessionFrames({ ...s, stale, view });
    push(ctx, sig, frames);
  });
}

$UD.connect(PLUGIN_UUID);
$UD.onConnected(() => console.log('[ctxmon] connected'));
// Sessão que a tecla mostra agora (mesma ordem do tick: N-ésima tecla = N-ésima janela).
function sessionAt(ctx) {
  const contexts = [...KEYS.keys()].sort((a, b) => position(a) - position(b));
  return readSessions()[contexts.indexOf(ctx)];
}

// Toque curto foca a janela; toque longo (>= LONG_PRESS_MS) alterna % de contexto <-> custo.
$UD.onKeyDown((msg) => {
  const ctx = msg?.context;
  if (!ctx) return;
  clearTimeout(PRESS.get(ctx));
  PRESS.set(ctx, setTimeout(() => {
    PRESS.delete(ctx);
    if (sessionAt(ctx)?.cost == null) return;
    VIEWS.set(ctx, VIEWS.get(ctx) === 'cost' ? 'pct' : 'cost');
    tick(true);
  }, LONG_PRESS_MS));
});
$UD.onKeyUp((msg) => {
  const ctx = msg?.context;
  if (!ctx || !PRESS.has(ctx)) return;   // sem timer pendente = já virou toque longo
  clearTimeout(PRESS.get(ctx));
  PRESS.delete(ctx);
  const s = sessionAt(ctx);
  if (s && !focusSession(s)) $UD.showAlert?.(ctx);
});
$UD.onRun(() => tick(true));
$UD.onAdd((msg) => {
  if ($UD.decodeContext(msg.context).uuid === DAY_UUID) { DAY_KEYS.set(msg.context, null); renderDay(true); return; }
  KEYS.set(msg.context, null); tick(true);
});
$UD.onSetActive((msg) => { if (msg.active) { tick(true); renderDay(true); } });
$UD.onClear((msg) => { for (const it of msg.param || []) { KEYS.delete(it.context); DAY_KEYS.delete(it.context); VIEWS.delete(it.context); clearTimeout(PRESS.get(it.context)); PRESS.delete(it.context); } });
$UD.onError((e) => console.log('[ctxmon] socket error', e));
$UD.onClose(() => console.log('[ctxmon] socket closed'));

setInterval(() => tick(), POLL_MS);
