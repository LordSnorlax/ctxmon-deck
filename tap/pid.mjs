// No Windows o `$PPID` do Git Bash é um PID do MSYS, que não existe para o Windows. Então o coletor
// descobre sozinho o processo da IA subindo a árvore de processos a partir de si mesmo.
import { execFileSync } from 'node:child_process';

// Dentre os ancestrais (do mais próximo ao mais distante), o primeiro que parece ser a IA.
export function pickAncestor(chain) {
  return chain.find((p) => /^(claude|node)(\.exe)?$/i.test(p.name))?.pid ?? null;
}

// Lê "pid|nome" por linha. Ignora linhas fora do formato.
export function parseChain(out) {
  return out.split(/\r?\n/).map((l) => l.trim().match(/^(\d+)\|(.+)$/)).filter(Boolean).map((m) => ({ pid: Number(m[1]), name: m[2] }));
}

// Só o PID (um inteiro validado) entra no script PowerShell; nada vindo de fora é interpolado.
export function ancestorScript(startPid) {
  if (!Number.isInteger(startPid) || startPid <= 0) throw new Error('pid inválido');
  return `$p = (Get-CimInstance Win32_Process -Filter "ProcessId=${startPid}").ParentProcessId; ` +
    'for ($i = 0; $i -lt 12 -and $p; $i++) { ' +
    '$x = Get-CimInstance Win32_Process -Filter "ProcessId=$p"; if (-not $x) { break }; ' +
    'Write-Output ("{0}|{1}" -f $x.ProcessId, $x.Name); $p = $x.ParentProcessId }';
}

export function windowsAiPid(selfPid = process.pid, run = execFileSync) {
  const out = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ancestorScript(selfPid)], { encoding: 'utf8', timeout: 8000, windowsHide: true });
  return pickAncestor(parseChain(out));
}
