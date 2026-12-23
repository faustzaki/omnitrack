// Logika keuangan murni (tanpa React / database) supaya mudah dites.
import { localDate, parseDate, rupiah } from './format';
import type { Budget, Recurring, Transaction, Transfer, Wallet } from '../types';
import { english, tr, trName } from './i18n';

export const DEFAULT_WALLET_ID = 'cash';

export interface LegacyMoney {
  grabProfit: number; // hasil log Grab lama, tetap dihitung sebagai pemasukan
  saved: number; // uang yang sudah disisihkan ke tabungan
}

export function walletBalances(wallets: Wallet[], txs: Transaction[], transfers: Transfer[], legacy: LegacyMoney) {
  const bal: Record<string, number> = {};
  for (const w of wallets) bal[w.id] = w.initial_balance;
  // Data tanpa dompet (atau dompetnya sudah dihapus) masuk ke dompet Tunai.
  const key = (id?: string | null) => (id && id in bal ? id : DEFAULT_WALLET_ID);
  const add = (id: string | null | undefined, n: number) => {
    bal[key(id)] = (bal[key(id)] ?? 0) + n;
  };
  for (const t of txs) add(t.wallet_id, t.type === 'income' ? t.amount : -t.amount);
  for (const t of transfers) {
    add(t.from_wallet_id, -t.amount);
    add(t.to_wallet_id, t.amount);
  }
  add(DEFAULT_WALLET_ID, legacy.grabProfit - legacy.saved);
  return bal;
}

export const monthKey = (d: Date) => localDate(d).slice(0, 7);
export const shiftMonth = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);

export function monthSummary(txs: Transaction[], month: string) {
  let income = 0;
  let expense = 0;
  const byCategory: Record<string, number> = {};
  for (const t of txs) {
    if (!t.date.startsWith(month)) continue;
    if (t.type === 'income') income += t.amount;
    else {
      expense += t.amount;
      byCategory[t.category] = (byCategory[t.category] ?? 0) + t.amount;
    }
  }
  return { income, expense, byCategory };
}

/** Jadwal berikutnya; tanggal 29–31 dijepit ke akhir bulan tanpa bergeser permanen. */
export function nextDate(date: string, frequency: Recurring['frequency'], anchorDay: number): string {
  const d = parseDate(date);
  if (frequency === 'weekly') {
    d.setDate(d.getDate() + 7);
    return localDate(d);
  }
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate();
  return localDate(new Date(d.getFullYear(), d.getMonth() + 1, Math.min(anchorDay, lastDay)));
}

export interface Insight {
  id: string;
  level: 'danger' | 'warn' | 'good' | 'info';
  title: string;
  body: string;
}

export function buildInsights(input: {
  txs: Transaction[];
  budgets: Budget[];
  recurring: Recurring[];
  balance: number;
  dailyLimit: number;
  now?: Date;
}): Insight[] {
  const { txs, budgets, recurring, balance, dailyLimit, now = new Date() } = input;
  const out: Insight[] = [];
  const today = localDate(now);
  const cur = monthSummary(txs, monthKey(now));

  const spentToday = txs.filter((t) => t.type === 'expense' && t.date === today).reduce((s, t) => s + t.amount, 0);
  if (dailyLimit > 0 && spentToday > dailyLimit) {
    out.push({ id: 'daily', level: 'danger', title: tr('Lewat batas harian'), body: tr('Hari ini sudah {0}, lebih {1} dari batas.', rupiah(spentToday), rupiah(spentToday - dailyLimit)) });
  }

  for (const b of budgets) {
    const used = cur.byCategory[b.category] ?? 0;
    const ratio = b.amount > 0 ? used / b.amount : 0;
    if (ratio > 1) out.push({ id: `budget-${b.category}`, level: 'danger', title: tr('Budget {0} jebol', b.category), body: tr('Terpakai {0} dari {1}.', rupiah(used), rupiah(b.amount)) });
    else if (ratio >= 0.8) out.push({ id: `budget-${b.category}`, level: 'warn', title: tr('Budget {0} hampir habis', b.category), body: tr('Sisa {0} untuk bulan ini.', rupiah(b.amount - used)) });
  }

  const limit = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3);
  const due = recurring.filter((r) => r.type === 'expense' && r.next_date <= localDate(limit));
  if (due.length > 0) {
    out.push({ id: 'due', level: 'warn', title: tr('{0} tagihan jatuh tempo', due.length), body: due.map((r) => `${r.note || trName(r.category)} ${rupiah(r.amount)}`).join(', ') });
  }

  // Bandingkan dengan periode yang sama bulan lalu (tanggal 1 s/d hari ini).
  const prevMonth = monthKey(shiftMonth(now, -1));
  const prevSame = monthSummary(txs.filter((t) => Number(t.date.slice(8, 10)) <= now.getDate()), prevMonth);
  const spike = Object.entries(cur.byCategory)
    .map(([c, v]) => ({ c, v, before: prevSame.byCategory[c] ?? 0 }))
    .filter((x) => x.before > 0 && x.v >= x.before * 1.3 && x.v - x.before >= 50000)
    .sort((a, b) => b.v - b.before - (a.v - a.before))[0];
  if (spike) {
    out.push({ id: 'spike', level: 'warn', title: tr('{0} naik {1}%', spike.c, Math.round((spike.v / spike.before - 1) * 100)), body: tr('{0} vs {1} di periode yang sama bulan lalu.', rupiah(spike.v), rupiah(spike.before)) });
  }

  // Proyeksi baru bermakna setelah beberapa hari data.
  const day = now.getDate();
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - day;
  if (day >= 5 && daysLeft > 0 && cur.expense > 0) {
    const projected = balance - (cur.expense / day) * daysLeft;
    out.push(
      projected < 0
        ? { id: 'forecast', level: 'danger', title: tr('Saldo bisa habis sebelum akhir bulan'), body: tr('Dengan pola sekarang, kurang sekitar {0}.', rupiah(-projected)) }
        : { id: 'forecast', level: 'info', title: tr('Perkiraan akhir bulan'), body: tr('Saldo kira-kira tersisa {0}.', rupiah(projected)) },
    );
  }

  if (cur.income > 0 && cur.expense <= cur.income * 0.8) {
    out.push({ id: 'rate', level: 'good', title: tr('Arus kas sehat'), body: tr('{0}% pemasukan bulan ini masih utuh.', Math.round((1 - cur.expense / cur.income) * 100)) });
  }

  const order = { danger: 0, warn: 1, info: 2, good: 3 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

const KEYWORDS: [string, RegExp][] = [
  ['Makanan', /\b(makan|minum|kopi|sarapan|jajan|nasi|ayam|bakso|mie|snack|resto|warteg|eat|breakfast|lunch|dinner|meal|food|drinks?|coffee|restaurant)\b/],
  ['Transport', /\b(bensin|parkir|ojek|gojek|grab|tol|kereta|bus|angkot|servis motor|fuel|parking|taxi|train|toll)\b/],
  ['Tagihan', /\b(listrik|air|wifi|internet|pulsa|kuota|kos|kontrakan|cicilan|langganan|electricity|water|rent|bills?|phone|subscription)\b/],
  ['Kuliah', /\b(kuliah|buku|fotokopi|print|ukt|spp|kampus|college|books?|tuition|campus)\b/],
  ['Kesehatan', /\b(obat|dokter|klinik|apotek|vitamin|medicine|doctor|clinic|pharmacy)\b/],
  ['Hiburan', /\b(nonton|bioskop|game|konser|netflix|spotify|liburan|movies?|cinema|concert|holiday)\b/],
  ['Belanja', /\b(belanja|baju|sepatu|skincare|sabun|indomaret|alfamart|shopee|tokopedia|shopping|clothes|shoes|groceries)\b/],
  ['Gaji', /\b(gaji|gajian|salary|payday|paycheck)\b/],
  ['Uang Saku', /\b(uang saku|kiriman|transferan|allowance)\b/],
  ['Usaha', /\b(jual|jualan|narik|orderan|sold|sales?)\b/],
  ['Bonus', /\b(bonus|thr|tips|hadiah)\b/],
];
const INCOME_WORDS = /\b(gaji|gajian|terima|dapat|dapet|bonus|thr|kiriman|transferan|jual|jualan|narik|pemasukan|uang saku|tips|salary|payday|paycheck|allowance|received|income|sold)\b/;

/** "makan siang 25rb" / "gaji 3,5jt" menjadi draf transaksi. Null kalau tidak ada nominal. */
export function parseQuickAdd(text: string) {
  const lower = text.toLowerCase();
  const matches = [...lower.matchAll(/(?:\brp\.?\s*|\b)(\d+(?:[.,]\d+)*)\s*(ribu|rb|k|thousand|juta|jt|million|mil|m)?\b/g)]
    // "3m" berarti juta dalam bahasa Inggris, tetapi miliar dalam bahasa Indonesia.
    .filter((m) => m[2] !== 'm' || english());
  const found = matches.map((m) => {
    const unit = m[2];
    const amount = unit
      ? Math.round(parseFloat(m[1]!.replace(',', '.')) * (/^(j|m)/.test(unit) ? 1e6 : 1e3))
      : Number(m[1]!.replace(/[.,]/g, ''));
    return { amount, hasUnit: !!unit, raw: m[0] };
  });
  // Angka bersatuan menang; kalau tidak ada, ambil yang terbesar ("2 kopi 30000").
  const best = found.sort((a, b) => Number(b.hasUnit) - Number(a.hasUnit) || b.amount - a.amount)[0];
  if (!best || best.amount <= 0) return null;

  const type: 'income' | 'expense' = INCOME_WORDS.test(lower) ? 'income' : 'expense';
  const allowed = type === 'income' ? ['Gaji', 'Uang Saku', 'Usaha', 'Bonus'] : null;
  const hit = KEYWORDS.find(([c, re]) => re.test(lower) && (allowed ? allowed.includes(c) : !['Gaji', 'Uang Saku', 'Usaha', 'Bonus'].includes(c)));
  return {
    type,
    amount: best.amount,
    category: hit?.[0] ?? (type === 'income' ? 'Pemasukan' : 'Lainnya'),
    note: lower.replace(best.raw, ' ').replace(/\s+/g, ' ').trim(),
  };
}
