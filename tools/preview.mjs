// Gera docs/preview.gif: grade de teclas renderizadas com o mesmo código do plugin.
// Uso: node tools/preview.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { sessionFrames, idleFrames, sleepingFrames, wakeFrames, doneFrames, dayFrames } from '../com.thaina.ctxmon.ulanziPlugin/plugin/renderer.js';
import { levelFor, levelProgress } from '../com.thaina.ctxmon.ulanziPlugin/plugin/stats.js';
import { svgsToGifBase64 } from '../com.thaina.ctxmon.ulanziPlugin/plugin/gif.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const keys = [
  sessionFrames({ name: 'todo-app', pct: 24, ai: 'claude' }),
  sessionFrames({ name: 'new-site', pct: 55, ai: 'copilot' }),
  sessionFrames({ name: 'scripts', pct: 72, ai: 'agy' }),
  sessionFrames({ name: 'refactor', pct: 88, ai: 'claude' }),
  sessionFrames({ name: 'notes-api', pct: 97, ai: 'claude' }),
  sessionFrames({ name: 'todo-app', pct: 40, ai: 'claude', state: 'working' }),
  sessionFrames({ name: 'new-site', pct: 40, ai: 'claude', state: 'waiting' }),
  sessionFrames({ name: 'refactor', pct: 62, ai: 'claude', stale: true }),
  sessionFrames({ name: 'notes-api', pct: 35, ai: 'claude', view: 'cost', cost: 4.72 }),
  idleFrames({ ai: 'copilot' }),
  sleepingFrames({ name: 'todo-app', ai: 'claude', note: 'volta 15:30' }),
  wakeFrames({ name: 'todo-app', ai: 'claude' }),
  doneFrames({ name: 'todo-app', ai: 'claude' }),
  ...[0, 3, 6, 10, 15].map((t) => dayFrames({ tasks: t, level: levelFor(t), progress: levelProgress(t) })),
];
const K = 200, GAP = 18, COLS = 6, ROWS = 3, PAD = 28;
const W = PAD * 2 + COLS * K + (COLS - 1) * GAP, H = PAD * 2 + ROWS * K + (ROWS - 1) * GAP;
const inner = (svg) => svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));

const N = 4;
const svgs = [...Array(N)].map((_, f) => {
  const tiles = keys.map((k, i) => {
    const x = PAD + (i % COLS) * (K + GAP), y = PAD + Math.floor(i / COLS) * (K + GAP);
    return `<clipPath id="c${i}"><rect x="${x}" y="${y}" width="${K}" height="${K}" rx="22"/></clipPath>` +
      `<g clip-path="url(#c${i})"><svg x="${x}" y="${y}" width="${K}" height="${K}" viewBox="0 0 200 200">${inner(k.svgs[f % k.svgs.length])}</svg></g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" rx="26" fill="#0e0e11"/>${tiles}</svg>`;
});
const gif = await svgsToGifBase64(svgs, svgs.map(() => 28));
writeFileSync(join(root, 'docs', 'preview.gif'), Buffer.from(gif, 'base64'));
console.log(`docs/preview.gif ${W}x${H}, ${Math.round(gif.length * 0.75 / 1024)} KB`);
