import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';

const ORCA_BIN = process.env.CTXMON_ORCA_BIN || '/Applications/Orca.app/Contents/Resources/bin/orca';
// O handle vem de uma variável de ambiente de outro processo: só passa se tiver o formato do Orca.
export const validHandle = (h) => typeof h === 'string' && /^term_[A-Za-z0-9-]{8,64}$/.test(h);

// Traz a janela da sessão para a frente via `orca terminal switch`. Devolve true se pediu o foco.
// Sem handle (terminal que não é o Orca) não há como saber qual janela focar: devolve false.
export function focusSession(session) {
  if (!validHandle(session?.orcaHandle) || !existsSync(ORCA_BIN)) return false;
  execFile(ORCA_BIN, ['terminal', 'switch', '--terminal', session.orcaHandle], { timeout: 5000 }, () => {});
  return true;
}
