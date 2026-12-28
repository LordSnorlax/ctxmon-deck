import UlanziApi from './plugin-common-node/index.js';
import { readSessions } from './sessions.js';
import { sessionFrames, idleFrames } from './renderer.js';
import { svgsToGifBase64 } from './gif.js';

const PLUGIN_UUID = 'com.thaina.ctxmon.plugin';
const POLL_MS = 2000;
const CACHE_MAX = 64;

const $UD = new UlanziApi();
const KEYS = new Map();   // context -> assinatura do último estado enviado
const CACHE = new Map();  // assinatura -> Promise<gif base64>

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

async function push(ctx, sig, frames) {
  try {
    const gif = await gifFor(sig, frames);
    if (KEYS.get(ctx) === sig) $UD.setGifDataIcon(ctx, gif);
  } catch (e) {
    CACHE.delete(sig);
    console.log('[ctxmon] gif falhou', e?.message);
  }
}

function tick(force = false) {
  const sessions = readSessions();
  const contexts = [...KEYS.keys()].sort((a, b) => position(a) - position(b));
  contexts.forEach((ctx, i) => {
    const s = sessions[i];
    const sig = s ? `${s.ai}|${s.name}|${s.pct == null ? 'n' : Math.round(s.pct)}` : 'idle';
    if (!force && KEYS.get(ctx) === sig) return;
    KEYS.set(ctx, sig);
    push(ctx, sig, s ? sessionFrames(s) : idleFrames());
  });
}

$UD.connect(PLUGIN_UUID);
$UD.onConnected(() => console.log('[ctxmon] connected'));
$UD.onAdd((msg) => { KEYS.set(msg.context, null); tick(true); });
$UD.onRun(() => tick(true));
$UD.onSetActive((msg) => { if (msg.active) tick(true); });
$UD.onClear((msg) => { for (const it of msg.param || []) KEYS.delete(it.context); });
$UD.onError((e) => console.log('[ctxmon] socket error', e));
$UD.onClose(() => console.log('[ctxmon] socket closed'));

setInterval(() => tick(), POLL_MS);
