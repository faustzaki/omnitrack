// Fakta tambahan untuk layar insight, dihitung di HP tanpa AI.
import { ADJUSTMENT } from './categories';
import { monthKey, monthSummary, shiftMonth, WEEKDAYS, type Insight } from './finance';
import { localDate, parseDate, rupiah } from './format';
import { tr, trName } from './i18n';
import type { Transaction } from '../types';

export function monthFacts(txs: Transaction[], now = new Date()): Insight[] {
  const out: Insight[] = [];
  const today = localDate(now);
  const real = txs.filter((t) => t.category !== ADJUSTMENT && t.date <= today);
  const month = monthKey(now);
  const cur = monthSummary(real, month);
  const spent = real.filter((t) => t.type === 'expense' && t.date.startsWith(month));
  if (!cur.expense) return out;
  const add = (id: string, title: string, body: string) => out.push({ id, title, body });

  const [name, value] = Object.entries(cur.byCategory).sort((a, b) => b[1] - a[1])[0]!;
  add('fact-top', tr('Paling banyak di {0}', trName(name)), tr('{0}, {1}% dari pengeluaran bulan ini.', rupiah(value), Math.round((value / cur.expense) * 100)));
  const perDay = cur.expense / now.getDate();
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  add('fact-pace', tr('Rata-rata {0} per hari', rupiah(perDay)), tr('Kalau lajunya sama, sebulan sekitar {0}.', rupiah(perDay * days)));
  const prev = monthSummary(real.filter((t) => Number(t.date.slice(8, 10)) <= now.getDate()), monthKey(shiftMonth(now, -1)));
  if (prev.expense) add('fact-prev', tr(cur.expense > prev.expense ? 'Lebih boros dari bulan lalu' : 'Lebih hemat dari bulan lalu'), tr('{0} vs {1} di periode yang sama bulan lalu.', rupiah(cur.expense), rupiah(prev.expense)));
  const small = spent.filter((t) => t.amount <= 30000);
  if (small.length >= 5) {
    const sum = small.reduce((n, t) => n + t.amount, 0);
    add('fact-small', tr('Jajan kecil ikut menumpuk'), tr('{0} transaksi di bawah Rp 30.000, totalnya {1}.', small.length, rupiah(sum)));
  }
  const byDay = new Array<number>(7).fill(0);
  for (const t of spent) byDay[parseDate(t.date).getDay()]! += t.amount;
  const peak = byDay.indexOf(Math.max(...byDay));
  if (spent.length >= 7) add('fact-day', tr('Paling sering bocor hari {0}', tr(WEEKDAYS[peak]!)), tr('Total {0} di hari itu bulan ini.', rupiah(byDay[peak]!)));
  if (cur.income) add('fact-left', tr('Sisa dari pemasukan bulan ini'), tr('{0} dari {1} yang masuk.', rupiah(cur.income - cur.expense), rupiah(cur.income)));
  return out;
}
