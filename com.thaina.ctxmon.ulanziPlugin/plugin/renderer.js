const SIZE = 200;
const BG = '#1f1f23';
const TRACK = '#2c2c33';
const DARK = '#15151a';
const FONT = '-apple-system,Helvetica,Arial,sans-serif';

// Humor por % de contexto usado. `motion` define a animação: flutuar (float) ou tremer (shake).
const MOODS = [
  { max: 60,  color: '#3ecf6b', eyes: 'open', motion: 'float' },
  { max: 80,  color: '#e3b341', eyes: 'half', motion: 'float' },
  { max: 92,  color: '#e8893c', eyes: 'open', sweat: true, motion: 'float-fast' },
  { max: 101, color: '#e3434c', eyes: 'dead', sweat: true, motion: 'shake' },
];

// Quadros de cada animação: deslocamento (dx, dy) do bichinho e duração em centésimos de segundo.
const MOTIONS = {
  float:        { frames: [[0, 0], [0, -3], [0, -6], [0, -3]], delay: 30 },
  'float-fast': { frames: [[0, 0], [0, -4], [0, -8], [0, -4]], delay: 14 },
  shake:        { frames: [[-4, 0], [4, 0], [-4, 0], [4, 0]], delay: 8 },
};

// Corpo do bichinho (12x8), sem os olhos.
const BODY = [
  '..XXXXXXXX..',
  '..XXXXXXXX..',
  '..XXXXXXXX..',
  '..XXXXXXXX..',
  'XXXXXXXXXXXX',
  'XXXXXXXXXXXX',
  '.X..X..X..X.',
  '.X..X..X..X.',
];
// Barriga cheia (>= PUFF_PCT): cabeça mais larga, sem escala (evita fresta de antialias entre os quadrados).
const BODY_PUFF = BODY.map((row, r) => (r < 4 ? '.XXXXXXXXXX.' : row));
const COLS = 12, CELL = 10, X0 = (SIZE - COLS * CELL) / 2, Y0 = 58;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const px = (c, r, fill, w = 1, h = 1) =>
  `<rect x="${X0 + c * CELL}" y="${Y0 + r * CELL}" width="${w * CELL + 0.5}" height="${h * CELL + 0.5}" fill="${fill}"/>`;
const text = (t, x, y, size, fill = '#fff', weight = 700, anchor = 'middle') =>
  `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}">${esc(t)}</text>`;

function body(color, puffed = false) {
  let out = '';
  (puffed ? BODY_PUFF : BODY).forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'X') out += px(c, r, color); }));
  return out;
}

function eyes(kind) {
  if (kind === 'sleep') return px(3, 3, DARK, 2) + px(7, 3, DARK, 2);
  if (kind === 'half') return px(3, 3, DARK) + px(8, 3, DARK);
  if (kind === 'dead') {
    const x = (c0) => [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]].map(([dc, dr]) => px(c0 + dc, 1 + dr, DARK)).join('');
    return x(2) + x(7);
  }
  return px(3, 2, DARK, 1, 2) + px(8, 2, DARK, 1, 2);
}

const sweat = () =>
  `<path d="M${X0 + 12 * CELL + 6} ${Y0 + 4} q8 14 0 18 q-8 -4 0 -18z" fill="#6cc4ff"/>`;

const doc = (inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">${inner}</svg>`;

const label = (name) => text(name.length > 12 ? name.slice(0, 11) + '…' : name, SIZE / 2, 36, 26, '#e6e6ea', 600);

// Selo por IA no canto inferior esquerdo.
const AIS = { claude: { tag: 'CC', color: '#d77757' }, copilot: { tag: 'GH', color: '#6e5bd8' }, agy: { tag: 'AG', color: '#3b82f6' } };
const badge = (ai) => {
  const a = AIS[ai];
  return a ? `<rect x="6" y="166" width="42" height="28" rx="6" fill="${a.color}"/>${text(a.tag, 27, 187, 19)}` : '';
};

// Acima disso o contexto está perto de estourar: bichinho "empanturrado" e moldura piscando.
export const PUFF_PCT = 85;
const AMBER = '#ffb020';
const STALE = '#7a7a84';

// Custo da sessão em dólar: "$0.42", "$12.3", "$120".
export const costLabel = (usd) => `$${usd < 10 ? usd.toFixed(2) : usd < 100 ? usd.toFixed(1) : Math.round(usd)}`;

// Reticências "pensando" (state=working) à esquerda da cabeça: 1, 2, 3, 2 pontos.
const thinking = (i) => [0, 1, 2].slice(0, [1, 2, 3, 2][i % 4])
  .map((n) => `<circle cx="${22 + n * 12}" cy="78" r="6" fill="#c4c4ce"/>`).join('');

// "!" âmbar (state=waiting): a janela espera você aprovar algo.
const alert = () => `${text('!', 30, 96, 50, AMBER, 800)}`;

// Moldura piscando (liga nos 2 primeiros quadros, desliga nos 2 últimos).
const frame = (color, i) => i % 4 < 2
  ? `<rect x="3" y="3" width="${SIZE - 6}" height="${SIZE - 6}" rx="18" fill="none" stroke="${color}" stroke-width="6"/>` : '';

// Sessão com dado: bichinho animado + barra + % grande. `state` (opcional) vem do hook:
// working = reticências, waiting = "!" + moldura âmbar. Acima de PUFF_PCT: barriga cheia + moldura do humor.
// `stale` (parada há tempo): cinza e de olho fechado, sem alertas. `view: 'cost'` troca a % grande pelo custo.
export function sessionFrames({ name, pct, ai, state, stale = false, view = 'pct', cost = null }) {
  if (pct == null) return idleFrames({ name, note: 'novo', ai });
  const p = Math.max(0, Math.min(100, pct));
  const base = MOODS.find((m) => p < m.max);
  const mood = stale ? { color: STALE, eyes: 'sleep', motion: 'float' } : base;
  const waiting = state === 'waiting';
  const working = state === 'working' && !waiting;
  const puffed = p >= PUFF_PCT && !stale;
  const showCost = view === 'cost' && cost != null;
  const big = showCost ? text(costLabel(cost), SIZE / 2 + 18, 190, 38, '#8fd3ff') : text(`${Math.round(p)}%`, SIZE / 2 + 18, 192, 46, mood.color);
  const motion = MOTIONS[working ? 'float-fast' : mood.motion];
  const frames = motion.frames;
  const delay = waiting || puffed ? Math.min(motion.delay, 30) : motion.delay;
  const barW = Math.max(8, Math.round(172 * p / 100));
  const svgs = frames.map(([dx, dy], i) => doc([
    `<rect width="${SIZE}" height="${SIZE}" fill="${BG}"/>`,
    label(name),
    `<g transform="translate(${dx} ${dy})">${body(mood.color, puffed)}${eyes(mood.eyes)}${mood.sweat ? sweat() : ''}</g>`,
    working ? thinking(i) : '',
    waiting ? alert() : '',
    `<rect x="14" y="146" width="172" height="10" rx="5" fill="${TRACK}"/>`,
    `<rect x="14" y="146" width="${barW}" height="10" rx="5" fill="${mood.color}"/>`,
    big,
    badge(ai),
    waiting ? frame(AMBER, i) : puffed ? frame(mood.color, i) : '',
  ].join('')));
  return { svgs, delays: frames.map(() => delay) };
}

// Sem janela / janela nova: bichinho cinza dormindo, com os "z" subindo ao lado.
export function idleFrames({ name = '', note = 'sem janela', ai, noteSize = 26 } = {}) {
  const zx = X0 + 12 * CELL + 4;
  const steps = [[0, 0.35, 0.0], [-6, 0.7, 0.35], [-12, 1, 0.7], [-18, 0.5, 1]];
  const svgs = steps.map(([dy, a, b]) => doc([
    `<rect width="${SIZE}" height="${SIZE}" fill="${BG}"/>`,
    name ? label(name) : '',
    body('#4a4a52') + eyes('sleep'),
    `<g fill="#9a9aa6" font-family="${FONT}" font-weight="700">` +
      `<text x="${zx}" y="${Y0 + 10 + dy}" font-size="16" opacity="${a}">z</text>` +
      `<text x="${zx + 12}" y="${Y0 - 6 + dy}" font-size="22" opacity="${Math.max(b, 0.25)}">Z</text></g>`,
    text(note, SIZE / 2 + 18, 188, noteSize, '#8a8a94', 600),
    badge(ai),
  ].join('')));
  return { svgs, delays: steps.map(() => 45) };
}

// Limite da assinatura estourado: mesmo bichinho dormindo, com a hora em que o token volta.
export const sleepingFrames = ({ name, ai, note }) => idleFrames({ name, ai, note, noteSize: 22 });

// Token voltou: bichinho verde pulando de olho aberto, com brilhos alternando nos cantos.
export function wakeFrames({ name, ai, word = 'voltou!' }) {
  const color = '#3ecf6b';
  const steps = [[0, 0], [-6, 1], [-12, 0], [-6, 1]];
  const spark = (x, y, on) => on
    ? `<g fill="#ffd166"><rect x="${x - 2}" y="${y - 9}" width="4" height="18"/><rect x="${x - 9}" y="${y - 2}" width="18" height="4"/></g>` : '';
  const svgs = steps.map(([dy, alt]) => doc([
    `<rect width="${SIZE}" height="${SIZE}" fill="${BG}"/>`,
    name ? label(name) : '',
    spark(30, 80, alt === 0), spark(172, 98, alt === 1), spark(22, 128, alt === 1), spark(180, 64, alt === 0),
    `<g transform="translate(0 ${dy})">${body(color)}${eyes('open')}</g>`,
    text(word, SIZE / 2 + 18, 192, 38, color),
    badge(ai),
  ].join('')));
  return { svgs, delays: steps.map(() => 14) };
}

// Sessão longa terminou: mesma festa do "voltou!", com outra palavra.
export const doneFrames = ({ name, ai }) => wakeFrames({ name, ai, word: 'pronto!' });

// Bichinho do dia: evolui com as tarefas concluídas. Nível 0 dorme; 2+ ganha antenas; 3+ coroa; 4 brilha.
const DAY_COLORS = ['#6b8f7a', '#3ecf6b', '#3bd1c6', '#e3b341', '#ff7ac6'];
const GOLD = '#ffd166';
function accessories(level) {
  let out = '';
  if (level >= 2) out += px(3, -2, '#9a9aa6') + px(8, -2, '#9a9aa6') + px(3, -1, '#9a9aa6') + px(8, -1, '#9a9aa6');
  if (level >= 3) out += [3, 5, 6, 8].map((c) => px(c, -2, GOLD)).join('') + px(3, -1, GOLD, 6);
  return out;
}
export function dayFrames({ tasks, level, progress }) {
  const color = DAY_COLORS[level];
  const steps = [[0, 0], [-4, 1], [-8, 0], [-4, 1]];
  const spark = (x, y, on) => on
    ? `<g fill="${GOLD}"><rect x="${x - 2}" y="${y - 8}" width="4" height="16"/><rect x="${x - 8}" y="${y - 2}" width="16" height="4"/></g>` : '';
  const svgs = steps.map(([dy, alt], i) => doc([
    `<rect width="${SIZE}" height="${SIZE}" fill="${BG}"/>`,
    text('HOJE', SIZE / 2, 32, 24, '#e6e6ea', 600),
    level >= 4 ? spark(28, 84, alt === 0) + spark(172, 100, alt === 1) + spark(24, 126, alt === 1) : '',
    `<g transform="translate(0 ${(level === 0 ? 0 : dy) + 6})">${body(color)}${accessories(level)}${eyes(level === 0 ? 'sleep' : 'open')}</g>`,
    `<rect x="14" y="156" width="172" height="8" rx="4" fill="${TRACK}"/>`,
    `<rect x="14" y="156" width="${Math.max(8, Math.round(172 * progress))}" height="8" rx="4" fill="${color}"/>`,
    `<rect x="6" y="168" width="46" height="26" rx="6" fill="${color}"/>${text(`NV${level}`, 29, 187, 18, DARK)}`,
    text(`${tasks} ${tasks === 1 ? 'tarefa' : 'tarefas'}`, SIZE / 2 + 22, 188, 26, color),
  ].join('')));
  return { svgs, delays: steps.map(() => (level === 0 ? 60 : 24)) };
}
