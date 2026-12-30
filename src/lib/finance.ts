// Logika keuangan murni (tanpa React / database) supaya mudah dites.
import { localDate, parseDate, rupiah } from './format';
import type { Recurring, Transaction, Transfer, Wallet } from '../types';
import { ADJUSTMENT } from './categories';
import { english, tr } from './i18n';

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

type Schedule = Pick<Recurring, 'frequency' | 'next_date' | 'anchor_day' | 'days'>;

/** Hari (0 = Minggu) atau tanggal yang dipilih. Jadwal lama hanya punya satu. */
export function dueDays(r: Schedule): number[] {
  const list = (r.days ?? '').split(',').filter(Boolean).map(Number);
  return list.length ? list : [r.frequency === 'weekly' ? parseDate(r.next_date).getDay() : r.anchor_day];
}

/** Jadwal berikutnya; tanggal 29–31 dijepit ke akhir bulan tanpa bergeser permanen. */
export function nextDate(r: Schedule): string {
  const d = parseDate(r.next_date);
  d.setDate(d.getDate() + 1);
  return firstDue(r.frequency, dueDays(r), localDate(d));
}

export const WEEKDAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/** Jatuh tempo pertama mulai `today`. `picks`: tanggal 1–31 untuk bulanan, hari 0 (Minggu)–6 untuk mingguan. */
export const firstDue = (frequency: Recurring['frequency'], picks: number[], today = localDate()): string =>
  picks.map((pick) => dueOn(frequency, pick, today)).sort()[0]!;

function dueOn(frequency: Recurring['frequency'], pick: number, today: string): string {
  const d = parseDate(today);
  if (frequency === 'weekly') {
    d.setDate(d.getDate() + ((pick - d.getDay() + 7) % 7));
    return localDate(d);
  }
  const inMonth = (offset: number) => {
    const lastDay = new Date(d.getFullYear(), d.getMonth() + offset + 1, 0).getDate();
    return localDate(new Date(d.getFullYear(), d.getMonth() + offset, Math.min(pick, lastDay)));
  };
  const now = inMonth(0);
  return now >= today ? now : inMonth(1);
}

/** Berapa hari sebuah jadwal sudah lewat; negatif berarti belum jatuh tempo. */
export const daysLate = (next: string, today = localDate()) => Math.round((parseDate(today).getTime() - parseDate(next).getTime()) / 86400000);

export function scheduleLabel(r: Schedule): string {
  const days = dueDays(r);
  if (r.frequency === 'monthly') return tr('Setiap tanggal {0}', [...days].sort((a, b) => a - b).join(', '));
  if (days.length === 7) return tr('Setiap hari');
  // Minggu ditaruh di akhir.
  return tr('Setiap hari {0}', [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((n) => tr(WEEKDAYS[n]!)).join(', '));
}

/** Perkiraan sebulan dari semua jadwal; jadwal mingguan dihitung 52 minggu setahun. */
export function monthlyRecurring(list: (Schedule & Pick<Recurring, 'type' | 'amount' | 'fee'>)[], now = new Date()) {
  const out = { income: 0, expense: 0, moved: 0, due: 0 };
  const end = localDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  for (const r of list) {
    const times = dueDays(r).length * (r.frequency === 'weekly' ? 52 / 12 : 1);
    if (r.type === 'income') out.income += r.amount * times;
    else if (r.type === 'expense') out.expense += r.amount * times;
    else {
      out.moved += r.amount * times;
      out.expense += (r.fee ?? 0) * times;
    }
    // Tagihan yang belum dibayar sampai akhir bulan, termasuk yang sudah telat.
    if (r.type !== 'expense') continue;
    for (let at: Schedule = r; at.next_date <= end; at = { ...at, next_date: nextDate(at) }) out.due += r.amount;
  }
  return { income: Math.round(out.income), expense: Math.round(out.expense), moved: Math.round(out.moved), due: out.due };
}

export interface SafeToSpend {
  /** Jatah untuk hari ini, sebelum dikurangi belanja hari ini. */
  perDay: number;
  /** Sisa jatah hari ini; negatif berarti lewat. */
  left: number;
  spentToday: number;
  /** Uang di awal hari, tagihan sampai `until`, dan sisihan tabungan. */
  money: number;
  /** Isi dompet investasi, tidak ikut dibagi. */
  invested: number;
  bills: number;
  savings: number;
  days: number;
  /** Hari terakhir yang harus ditutup uang ini. */
  until: string;
  /** Benar kalau batasnya pemasukan rutin berikutnya, bukan akhir bulan. */
  untilIncome: boolean;
}

/** Uang yang boleh dipakai hari ini tanpa mengganggu tagihan dan target tabungan. */
export function safeToSpend(input: {
  balance: number;
  txs: (Pick<Transaction, 'type' | 'amount' | 'date'> & { category?: string })[];
  recurring: (Schedule & Pick<Recurring, 'type' | 'amount' | 'wallet_id' | 'to_wallet_id' | 'fee'>)[];
  goals: { target_amount: number; current_amount: number; target_date: string | null }[];
  wallets?: Pick<Wallet, 'id' | 'invest'>[];
  balances?: Record<string, number>;
  now?: Date;
}): SafeToSpend {
  const { balance, txs, recurring, goals, wallets = [], balances = {}, now = new Date() } = input;
  const locked = new Set(wallets.filter((w) => w.invest).map((w) => w.id));
  const invested = [...locked].reduce((n, id) => n + (balances[id] ?? 0), 0);
  const today = localDate(now);
  const addDays = (n: number) => localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
  const daysTo = (date: string) => Math.round((parseDate(date).getTime() - parseDate(today).getTime()) / 86400000);

  // Uang harus cukup sampai sehari sebelum pemasukan rutin berikutnya, atau sampai akhir bulan.
  const income = recurring.filter((r) => r.type === 'income' && r.next_date > today && r.next_date <= addDays(35)).map((r) => r.next_date).sort()[0];
  const until = income ? addDays(daysTo(income) - 1) : localDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const days = daysTo(until) + 1;

  let bills = 0;
  for (const r of recurring) {
    if (r.type === 'income' || locked.has(r.wallet_id ?? '')) continue;
    // Pindah dana antar dompet belanja hanya memakan potongannya; ke dompet investasi, semuanya.
    const cost = r.type === 'expense' || locked.has(r.to_wallet_id ?? '') ? r.amount : r.fee ?? 0;
    for (let at: Schedule = r; at.next_date <= until; at = { ...at, next_date: nextDate(at) }) bills += cost;
  }

  let savings = 0;
  for (const g of goals) {
    const rest = g.target_amount - g.current_amount;
    if (rest <= 0 || !g.target_date || !/^\d{4}-\d{2}-\d{2}$/.test(g.target_date)) continue;
    savings += rest * Math.min(1, days / Math.max(1, daysTo(g.target_date) + 1));
  }

  const spentToday = txs.filter((t) => t.type === 'expense' && t.date === today && t.category !== ADJUSTMENT).reduce((n, t) => n + t.amount, 0);
  const money = balance - invested + spentToday;
  // Dibulatkan ke bawah ke ratusan supaya angkanya enak dipakai.
  const perDay = Math.max(0, Math.floor((money - bills - savings) / days / 100) * 100);
  return { perDay, left: perDay - spentToday, spentToday, money, invested, bills, savings: Math.round(savings), days, until, untilIncome: !!income };
}

export interface Insight {
  id: string;
  title: string;
  body: string;
  /** Penjelasan lebih panjang untuk pop up. */
  detail?: string;
}

/** Pola belanja yang tidak biasa. Pengingat (tagihan, budget, batas harian) ada di lonceng, bukan di sini. */
export function findAnomalies(txs: Transaction[], now = new Date()): Insight[] {
  const out: Insight[] = [];
  const today = localDate(now);
  const ago = (n: number) => localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
  const real = txs.filter((t) => t.category !== ADJUSTMENT);
  const expenses = real.filter((t) => t.type === 'expense' && t.date <= today);

  // Satu transaksi seminggu terakhir yang jauh di atas kebiasaan kategorinya.
  const big = expenses
    .filter((t) => t.date > ago(7) && t.amount >= 50000)
    .map((t) => {
      const past = expenses.filter((x) => x.id !== t.id && x.category === t.category && x.date > ago(90)).map((x) => x.amount).sort((a, b) => a - b);
      return { t, usual: past.length >= 4 ? past[Math.floor(past.length / 2)]! : 0 };
    })
    .filter((x) => x.usual > 0 && x.t.amount >= x.usual * 3)
    .sort((a, b) => b.t.amount / b.usual - a.t.amount / a.usual)[0];
  if (big) {
    out.push({ id: `big-${big.t.id}`, title: tr('{0} kali ini tidak biasa', big.t.category), body: tr('{0} pada {1}, padahal biasanya sekitar {2}.', rupiah(big.t.amount), big.t.date, rupiah(big.usual)) });
  }

  // Dibandingkan dengan periode yang sama bulan lalu (tanggal 1 sampai hari ini).
  const cur = monthSummary(real, monthKey(now));
  const prev = monthSummary(real.filter((t) => Number(t.date.slice(8, 10)) <= now.getDate()), monthKey(shiftMonth(now, -1)));
  const spike = Object.entries(cur.byCategory)
    .map(([c, v]) => ({ c, v, before: prev.byCategory[c] ?? 0 }))
    .filter((x) => x.before > 0 && x.v >= x.before * 1.3 && x.v - x.before >= 50000)
    .sort((a, b) => b.v - b.before - (a.v - a.before))[0];
  if (spike) {
    out.push({ id: `spike-${spike.c}-${monthKey(now)}`, title: tr('{0} naik {1}%', spike.c, Math.round((spike.v / spike.before - 1) * 100)), body: tr('{0} vs {1} di periode yang sama bulan lalu.', rupiah(spike.v), rupiah(spike.before)) });
  }

  // Hari ini jauh lebih boros daripada rata-rata harian 30 hari terakhir.
  const spentToday = expenses.filter((t) => t.date === today).reduce((n, t) => n + t.amount, 0);
  const before = expenses.filter((t) => t.date < today && t.date >= ago(30));
  const days = new Set(before.map((t) => t.date)).size;
  const average = before.reduce((n, t) => n + t.amount, 0) / 30;
  if (days >= 7 && spentToday >= 50000 && spentToday >= average * 3) {
    out.push({ id: `day-${today}`, title: tr('Hari ini lebih boros dari biasanya'), body: tr('Sudah keluar {0}, rata-rata harianmu {1}.', rupiah(spentToday), rupiah(average)) });
  }
  return out;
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

const INCOME_CATEGORIES = ['Gaji', 'Uang Saku', 'Usaha', 'Bonus'];

export function guessCategory(type: 'income' | 'expense', text: string): string {
  const lower = text.toLowerCase();
  const hit = KEYWORDS.find(([c, re]) => INCOME_CATEGORIES.includes(c) === (type === 'income') && re.test(lower));
  return hit?.[0] ?? (type === 'income' ? 'Pemasukan' : 'Lainnya');
}

const UNITS: Record<string, number> = { nol: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9 };
const NUMBER_WORD = 'nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|seratus|seribu|sejuta|setengah|belas|puluh|ratus|ribu|juta';
const NUMBER_RUN = new RegExp(`(?<![\\w.,])(?:\\d+|${NUMBER_WORD})(?:\\s+(?:\\d+|${NUMBER_WORD}))+(?![\\w])|\\b(?:seratus|seribu|sejuta)\\b`, 'g');

/** "dua puluh lima ribu" menjadi "25000". Angka kecil seperti "dua kopi" dibiarkan. */
export function wordsToNumbers(text: string): string {
  return text.replace(NUMBER_RUN, (run) => {
    const words = run.split(/\s+/);
    // "25 ribu" sudah dibaca parseQuickAdd; "2 25000" bukan satu bilangan.
    if (words.every((w) => /^\d+$/.test(w))) return run;
    let total = 0;
    let group = 0; // di bawah seribu
    let last = 0;
    let half = false;
    for (const w of words) {
      if (w === 'setengah') half = true;
      else if (w === 'sepuluh' || w === 'sebelas') { group += w === 'sepuluh' ? 10 : 11; last = 0; }
      else if (w === 'seratus') { group += 100; last = 0; }
      else if (w === 'belas') { group += 10; last = 0; }
      else if (w === 'puluh' || w === 'ratus') { group += last * ((w === 'puluh' ? 10 : 100) - 1); last = 0; }
      else if (w === 'ribu' || w === 'juta' || w === 'seribu' || w === 'sejuta') {
        const scale = w.endsWith('juta') ? 1e6 : 1e3;
        total += ((w.startsWith('se') ? 1 : group) + (half ? 0.5 : 0)) * scale;
        group = 0; last = 0; half = false;
      } else { last = /^\d/.test(w) ? Number(w) : UNITS[w]!; group += last; }
    }
    const value = total + group;
    return value >= 100 ? String(value) : run;
  });
}

/** "makan siang 25rb" / "gaji 3,5jt" menjadi draf transaksi. Null kalau tidak ada nominal. */
export function parseQuickAdd(text: string) {
  const lower = wordsToNumbers(text.toLowerCase());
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
  return {
    type,
    amount: best.amount,
    category: guessCategory(type, lower),
    note: lower.replace(best.raw, ' ').replace(/\s+/g, ' ').trim(),
  };
}
