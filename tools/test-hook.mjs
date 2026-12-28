// Uso: node tools/test-hook.mjs — confere o mapa evento do hook -> estado.
import assert from 'node:assert/strict';
import { stateFor } from '../tap/hook.mjs';

const cases = [
  [{ hook_event_name: 'UserPromptSubmit' }, 'working'],
  [{ hook_event_name: 'PreToolUse' }, 'working'],
  [{ hook_event_name: 'PostToolUse' }, 'working'],
  [{ hook_event_name: 'Stop' }, 'idle'],
  [{ hook_event_name: 'Notification', notification_type: 'permission_prompt' }, 'waiting'],
  [{ hook_event_name: 'Notification', notification_type: 'idle_prompt' }, 'idle'],
  [{ hook_event_name: 'Notification', message: 'Claude needs your permission to use Bash' }, 'waiting'],
  [{ hook_event_name: 'Notification', message: 'Claude is waiting for your input' }, 'idle'],
  [{ hook_event_name: 'SessionStart' }, null],
];
for (const [input, want] of cases) assert.equal(stateFor(input), want, JSON.stringify(input));
console.log(`ok: ${cases.length} casos`);
