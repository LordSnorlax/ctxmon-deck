// Uso: node tools/test-platform.mjs — partes dependentes de sistema que dá para checar em qualquer SO.
import assert from 'node:assert/strict';
import { notifyCommand } from '../com.thaina.ctxmon.ulanziPlugin/plugin/notify.js';
import { pickAncestor, parseChain, ancestorScript, windowsAiPid } from '../tap/pid.mjs';
import { svgsToGifPortable } from '../com.thaina.ctxmon.ulanziPlugin/plugin/gif.js';
import { sessionFrames, dayFrames } from '../com.thaina.ctxmon.ulanziPlugin/plugin/renderer.js';

// Aviso: o texto (que vem de nome de pasta) nunca vira código
const evil = '"; Start-Process calc; $(whoami) `x';
const w = notifyCommand('win32', evil, 'msg', { A: '1' });
assert.equal(w.file, 'powershell.exe');
assert.ok(!w.args.join(' ').includes('Start-Process calc'), 'texto externo fora do script (win)');
assert.equal(w.env.CTXMON_TITLE, evil); assert.equal(w.env.CTXMON_MSG, 'msg'); assert.equal(w.env.A, '1');
const m = notifyCommand('darwin', evil, 'msg');
assert.equal(m.file, 'osascript');
assert.deepEqual(m.args.slice(-2), [evil, 'msg'], 'texto vai como argumento (mac)');
assert.ok(!m.args.slice(0, -2).some((a) => a.includes('Start-Process')), 'texto externo fora do script (mac)');

// PID da IA no Windows
const chain = parseChain('4242|bash.exe\r\n 3100|claude.exe\r\nlixo\r\n8|explorer.exe\r\n');
assert.deepEqual(chain, [{ pid: 4242, name: 'bash.exe' }, { pid: 3100, name: 'claude.exe' }, { pid: 8, name: 'explorer.exe' }]);
assert.equal(pickAncestor(chain), 3100);
assert.equal(pickAncestor([{ pid: 1, name: 'bash.exe' }, { pid: 7, name: 'node.exe' }]), 7, 'claude instalado via npm roda como node.exe');
assert.equal(pickAncestor([{ pid: 1, name: 'bash.exe' }, { pid: 2, name: 'explorer.exe' }]), null);
assert.throws(() => ancestorScript('1; calc'), /pid inválido/); assert.throws(() => ancestorScript(-1)); assert.throws(() => ancestorScript(0));
assert.match(ancestorScript(1234), /ProcessId=1234"/);
assert.equal(windowsAiPid(55, (file, args) => { assert.equal(file, 'powershell.exe'); assert.match(args.at(-1), /ProcessId=55"/); return '9|bash.exe\n77|claude.exe\n'; }), 77);

// Imagem da tecla no caminho portátil (o do Windows): GIF válido, com todos os quadros e o tamanho certo
const f = sessionFrames({ name: 'todo-app', pct: 40, ai: 'claude', state: 'working' });
const gif = Buffer.from(await svgsToGifPortable(f.svgs, f.delays), 'base64');
assert.equal(gif.subarray(0, 6).toString(), 'GIF89a');
assert.equal(gif.readUInt16LE(6), 200); assert.equal(gif.readUInt16LE(8), 200);
const frames = [...gif.subarray(13)].reduce((n, b, i, a) => (b === 0x21 && a[i + 1] === 0xf9 && a[i + 2] === 0x04 ? n + 1 : n), 0);
assert.ok(frames >= f.svgs.length, `quadros: ${frames}`);
const d = dayFrames({ tasks: 6, level: 2, progress: 0 });
assert.ok((await svgsToGifPortable(d.svgs, d.delays)).length > 100);
console.log('ok');
