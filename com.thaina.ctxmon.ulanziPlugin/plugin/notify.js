import { execFile } from 'node:child_process';

// Script fixo do Windows: o texto do aviso chega por variável de ambiente, nunca interpolado no script
// (o nome da janela vem de uma pasta e não pode virar código PowerShell).
const WIN_SCRIPT =
  'Add-Type -AssemblyName System.Windows.Forms,System.Drawing; ' +
  '$n = New-Object System.Windows.Forms.NotifyIcon; $n.Icon = [System.Drawing.SystemIcons]::Information; $n.Visible = $true; ' +
  '$n.ShowBalloonTip(5000, $env:CTXMON_TITLE, $env:CTXMON_MSG, [System.Windows.Forms.ToolTipIcon]::Info); ' +
  '[System.Media.SystemSounds]::Asterisk.Play(); Start-Sleep -Seconds 6; $n.Dispose()';

// Monta o comando do aviso por plataforma (função pura, testável sem disparar nada).
export function notifyCommand(platform, title, message, env = process.env) {
  if (platform === 'win32') {
    return {
      file: 'powershell.exe',
      args: ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', WIN_SCRIPT],
      env: { ...env, CTXMON_TITLE: title, CTXMON_MSG: message },
    };
  }
  // macOS: título e mensagem vão como argumentos do script, nunca dentro do texto do AppleScript.
  return {
    file: 'osascript',
    args: ['-e', 'on run {t, m}', '-e', 'display notification m with title t sound name "Glass"', '-e', 'end run', title, message],
    env,
  };
}

// Aviso do sistema com som. Falha em silêncio (sem permissão de notificação, etc.).
export function notify(title, message) {
  const c = notifyCommand(process.platform, title, message);
  execFile(c.file, c.args, { env: c.env, windowsHide: true }, () => {});
}
