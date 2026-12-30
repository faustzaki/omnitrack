import { monthKey, monthSummary } from './finance';
import { ADJUSTMENT } from './categories';
import { localDate, parseDate, rupiah } from './format';
import type { Finance } from '../services/financeData';
import { tr, trName } from './i18n';

export type Notif = { id: string; kind: 'bill' | 'budget' | 'daily' | 'saving'; level: 'danger' | 'warn' | 'info'; title: string; body: string; path: string; focus?: string };

const daysBetween = (from: string, to: string) => Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86400000);

/** Pengingat yang dihitung dari data: tagihan, budget, batas harian, dan tabungan. */
export function buildNotifs(data: Finance, dailyLimit: number, now = new Date()): Notif[] {
  const today = localDate(now);
  const list: Notif[] = [];

  for (const r of data.recurring) {
    const days = daysBetween(today, r.next_date);
    if (days > 7) continue;
    const name = r.note || (r.type === 'transfer' ? tr('Pindah dana') : trName(r.category));
    const when = days < 0 ? tr('terlambat {0} hari', -days) : days === 0 ? tr('jatuh tempo hari ini') : tr('jatuh tempo {0} hari lagi', days);
    list.push({ id: `bill-${r.id}-${r.next_date}`, kind: 'bill', level: days <= 0 ? 'danger' : 'warn', title: `${name} ${when}`, body: `${rupiah(r.amount)} · ${r.next_date}`, path: '/finance/recurring', focus: r.id });
  }

  const month = monthKey(now);
  const spent = monthSummary(data.txs, month).byCategory;
  for (const b of data.budgets) {
    const used = spent[b.category] ?? 0;
    if (used < b.amount * 0.8) continue;
    const over = used > b.amount;
    list.push({ id: `budget-${b.category}-${month}-${over ? 'lewat' : 'hampir'}`, kind: 'budget', level: over ? 'danger' : 'warn', title: over ? tr('Budget {0} terlewati', b.category) : tr('Budget {0} hampir habis', b.category), body: tr('{0} dari {1}', rupiah(used), rupiah(b.amount)), path: '/finance/budget', focus: b.id });
  }

  const todaySpent = data.txs.filter((t) => t.type === 'expense' && t.date === today && t.category !== ADJUSTMENT).reduce((s, t) => s + t.amount, 0);
  if (dailyLimit > 0 && todaySpent > dailyLimit) {
    list.push({ id: `daily-${today}`, kind: 'daily', level: 'danger', title: tr('Batas harian terlewati'), body: tr('Hari ini {0} dari {1}', rupiah(todaySpent), rupiah(dailyLimit)), path: '/finance/history' });
  }

  const period = { Harian: 1, Mingguan: 7, Bulanan: 30 } as const;
  for (const g of data.goals) {
    const every = period[g.frequency as keyof typeof period];
    if (!every || g.current_amount >= g.target_amount) continue;
    const last = data.records.filter((r) => r.saving_goal_id === g.id).map((r) => r.date).sort().pop();
    if (last && daysBetween(last, today) < every) continue;
    list.push({ id: `save-${g.id}-${last ?? 'baru'}`, kind: 'saving', level: 'info', title: tr('Waktunya menabung: {0}', g.title), body: tr('Kurang {0}', rupiah(g.target_amount - g.current_amount)), path: '/finance/saving', focus: g.id });
  }

  const order = { danger: 0, warn: 1, info: 2 };
  return list.sort((a, b) => order[a.level] - order[b.level]);
}
