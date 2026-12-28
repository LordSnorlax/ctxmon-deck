// Estado "dormindo / acordou" do limite da assinatura do Claude (5h e 7 dias).
// O limite é da conta, não da janela: vale para todas as sessões Claude ao mesmo tempo.
export const WAKE_MS = 20_000;

// Snapshot mais recente (maior ts) entre as sessões Claude que trouxeram `limits`.
export function latestLimits(sessions) {
  let best = null;
  for (const s of sessions) {
    if (s.ai !== 'claude' || !s.limits) continue;
    if (!best || s.ts > best.ts) best = { ts: s.ts, ...s.limits };
  }
  return best;
}

// Claude: bloqueado = janela em 100% com reset futuro. Havendo duas, vale a que demora mais a voltar.
export function claudeBlock(snap, now) {
  if (!snap) return null;
  const hit = [['5h', snap.five], ['7d', snap.seven]]
    .filter(([, w]) => w && w.pct >= 100 && w.resetsAt > now)
    .map(([win, w]) => ({ win, until: w.resetsAt }));
  return hit.sort((a, b) => b.until - a.until)[0] || null;
}

// state: { mode: 'ok' | 'asleep' | 'awake', ... }. `block` = { until, win } | null (bloqueio detectado agora);
// `seenTs` = instante da leitura mais nova que a fonte devolveu. Devolve { state, woke } — woke só no instante da volta.
export function stepLimit(state, block, seenTs, now) {
  const b = block;
  if (b) return { state: { mode: 'asleep', ...b, since: state.mode === 'asleep' ? state.since : now }, woke: false };
  if (state.mode === 'asleep') {
    // Sem sessão Claude viva não há snapshot: só acordamos na hora do reset ou com leitura nova abaixo de 100%.
    const cleared = now >= state.until || (seenTs != null && seenTs > state.since);
    if (!cleared) return { state, woke: false };
    return { state: { mode: 'awake', wakeAt: now }, woke: true };
  }
  if (state.mode === 'awake' && now - state.wakeAt > WAKE_MS) return { state: { mode: 'ok' }, woke: false };
  return { state, woke: false };
}

// "volta 15:30" (mesmo dia), "volta qui 05:00" (esta semana) ou "volta 01/01" (mais longe), no fuso local.
export function untilLabel(until, now = Date.now(), dateOnly = false) {
  const d = new Date(until), p = (n) => String(n).padStart(2, '0');
  const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
  if (d.toDateString() === new Date(now).toDateString()) return `volta ${hm}`;
  if (dateOnly || until - now > 6 * 86_400_000) return `volta ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
  return `volta ${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][d.getDay()]} ${hm}`;
}
