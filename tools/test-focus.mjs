// Uso: node tools/test-focus.mjs — o handle vem do ambiente de outro processo, então é validado antes do execFile.
import assert from 'node:assert/strict';
import { validHandle, focusSession } from '../com.thaina.ctxmon.ulanziPlugin/plugin/focus.js';

assert.equal(validHandle('term_c4fc9f0c-f646-4c16-82c4-33479b9c7dc3'), true);
for (const bad of [null, '', 'term_', 'term_abc', 'x; rm -rf ~', 'term_aaaaaaaa; id', '--terminal', 'term_aaaaaaaa bbbb']) {
  assert.equal(validHandle(bad), false, String(bad));
}
assert.equal(focusSession({ orcaHandle: null }), false, 'sem handle não faz nada');
assert.equal(focusSession(undefined), false);
console.log('ok');
