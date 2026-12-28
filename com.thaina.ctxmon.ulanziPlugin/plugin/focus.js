import { execFile, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const MAC_ORCA = '/Applications/Orca.app/Contents/Resources/bin/orca';
let cachedBin; // undefined = ainda não procurou; null = não achou

// Onde está o `orca`: variável de ambiente, caminho do app no macOS ou o PATH (`where` no Windows, `which` nos outros).
export function orcaBin() {
  if (cachedBin !== undefined) return cachedBin;
  const find = (cmd) => { try { return execFileSync(cmd, ['orca'], { encoding: 'utf8', windowsHide: true }).split(/\r?\n/)[0].trim() || null; } catch { return null; } };
  const env = process.env.CTXMON_ORCA_BIN;
  cachedBin = (env && existsSync(env) ? env : null)
    || (existsSync(MAC_ORCA) ? MAC_ORCA : null)
    || find(process.platform === 'win32' ? 'where' : 'which');
  return cachedBin;
}
// O handle vem de uma variável de ambiente de outro processo: só passa se tiver o formato do Orca.
export const validHandle = (h) => typeof h === 'string' && /^term_[A-Za-z0-9-]{8,64}$/.test(h);

// Traz a janela da sessão para a frente via `orca terminal switch`. Devolve true se pediu o foco.
// Sem handle (terminal que não é o Orca) não há como saber qual janela focar: devolve false.
export function focusSession(session) {
  const bin = validHandle(session?.orcaHandle) ? orcaBin() : null;
  if (!bin) return false;
  execFile(bin, ['terminal', 'switch', '--terminal', session.orcaHandle], { timeout: 5000, windowsHide: true }, () => {});
  return true;
}
