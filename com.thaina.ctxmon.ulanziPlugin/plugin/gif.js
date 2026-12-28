import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = promisify(execFile);

// Lê um GIF de 1 quadro (saída do sips) e devolve paleta + dados LZW prontos para reaproveitar.
function parseGif(buf) {
  let p = 6;
  const w = buf.readUInt16LE(p), h = buf.readUInt16LE(p + 2), packed = buf[p + 4];
  p += 7;
  let gct = null;
  if (packed & 0x80) { const n = 3 * (1 << ((packed & 7) + 1)); gct = buf.subarray(p, p + n); p += n; }
  for (;;) {
    const b = buf[p];
    if (b === 0x21) { p += 2; while (buf[p] !== 0) p += buf[p] + 1; p += 1; continue; }
    if (b !== 0x2c) throw new Error('GIF inesperado');
    const ip = buf[p + 9];
    const left = buf.readUInt16LE(p + 1), top = buf.readUInt16LE(p + 3);
    p += 10;
    let ct = gct;
    if (ip & 0x80) { const n = 3 * (1 << ((ip & 7) + 1)); ct = buf.subarray(p, p + n); p += n; }
    if (!ct || left || top) throw new Error('GIF sem paleta ou com quadro parcial');
    const start = p;
    p += 1;
    while (buf[p] !== 0) p += buf[p] + 1;
    p += 1;
    return { w, h, ct, interlaced: !!(ip & 0x40), data: buf.subarray(start, p) };
  }
}

function assemble(frames, delaysCs) {
  const { w, h } = frames[0];
  const out = [Buffer.from('GIF89a')];
  const lsd = Buffer.alloc(7);
  lsd.writeUInt16LE(w, 0); lsd.writeUInt16LE(h, 2); lsd[4] = 0x70;
  out.push(lsd, Buffer.from([0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0'), 0x03, 0x01, 0x00, 0x00, 0x00]));
  frames.forEach((f, i) => {
    const gce = Buffer.from([0x21, 0xf9, 0x04, 0x04, 0, 0, 0, 0x00]);
    gce.writeUInt16LE(delaysCs[i], 4);
    const desc = Buffer.alloc(10);
    desc[0] = 0x2c; desc.writeUInt16LE(w, 5); desc.writeUInt16LE(h, 7);
    const bits = Math.log2(f.ct.length / 3) - 1;
    desc[9] = 0x80 | (f.interlaced ? 0x40 : 0) | bits;
    out.push(gce, desc, f.ct, f.data);
  });
  out.push(Buffer.from([0x3b]));
  return Buffer.concat(out);
}

// Caminho portátil (Windows/Linux): rasteriza com resvg e codifica com gifenc, sem depender do `sips`.
// Fonte do sistema (Arial existe no Windows). Importa sob demanda para o macOS nem carregar o binário nativo.
export async function svgsToGifPortable(svgs, delaysCs) {
  const [{ Resvg }, gifenc] = await Promise.all([import('@resvg/resvg-js'), import('gifenc')]);
  const { GIFEncoder, quantize, applyPalette } = gifenc.default ?? gifenc; // gifenc é CommonJS: no import dinâmico as funções vêm em `default`
  const gif = GIFEncoder();
  svgs.forEach((svg, i) => {
    const img = new Resvg(svg, { font: { loadSystemFonts: true, defaultFontFamily: 'Arial' } }).render();
    const rgba = img.pixels;
    const palette = quantize(rgba, 256);
    gif.writeFrame(applyPalette(rgba, palette), img.width, img.height, { palette, delay: delaysCs[i] * 10 });
  });
  gif.finish();
  return Buffer.from(gif.bytes()).toString('base64');
}

// svgs: strings SVG (mesmo tamanho). Devolve um GIF animado em base64.
export async function svgsToGifBase64(svgs, delaysCs) {
  if (process.platform !== 'darwin') return svgsToGifPortable(svgs, delaysCs);
  const dir = await mkdtemp(join(tmpdir(), 'ctxmon-'));
  try {
    const frames = await Promise.all(svgs.map(async (svg, i) => {
      const src = join(dir, `f${i}.svg`), dst = join(dir, `f${i}.gif`);
      await writeFile(src, svg);
      await run('/usr/bin/sips', ['-s', 'format', 'gif', src, '--out', dst]);
      return parseGif(await readFile(dst));
    }));
    return assemble(frames, delaysCs).toString('base64');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
