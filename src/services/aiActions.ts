import { DEFAULT_WALLET_ID, monthKey, monthSummary, nextDate, shiftMonth } from '../lib/finance';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, localDate, newId, parseDate, rupiah } from '../lib/format';
import type { Recurring, SavingGoal, Transaction } from '../types';
import type { Finance } from './financeData';
import { deleteSavingGoal, deleteSavingRecord, deleteTransaction, removeRow, saveRow } from './localDb';
import { EN_DATA } from '../lib/en';
import { tr, trName } from '../lib/i18n';

// Jembatan antara OmniAI dan data lokal. AI hanya boleh mengusulkan: setiap usulan diperiksa
// di sini, ditampilkan ke pengguna, dan baru dijalankan setelah pengguna menekan Simpan.

const OPS = [
  'tambah_transaksi', 'ubah_transaksi', 'hapus_transaksi', 'transfer',
  'atur_budget', 'hapus_budget',
  'tambah_target', 'hapus_target', 'setor_tabungan',
  'tambah_rutin', 'bayar_rutin', 'hapus_rutin',
  'tambah_dompet',
] as const;
const MAX_ACTIONS = 20;

export type AiAction = Record<string, unknown> & { aksi: (typeof OPS)[number] };
type Undo = () => Promise<unknown>;
export type Step = { title: string; detail: string; danger?: boolean };
type Plan = Step & { run: () => Promise<Undo> };

const text = (description: string) => ({ type: 'STRING', description });

/** Alat yang boleh dipanggil Gemini. */
export const AI_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'cari_transaksi',
        description: 'Membaca riwayat transaksi pengguna beserta id-nya. Pakai sebelum menjawab pertanyaan rinci atau sebelum mengubah dan menghapus transaksi.',
        parameters: {
          type: 'OBJECT',
          properties: {
            dari: text('Tanggal awal YYYY-MM-DD'),
            sampai: text('Tanggal akhir YYYY-MM-DD'),
            jenis: { type: 'STRING', enum: ['expense', 'income'] },
            kategori: text('Nama kategori'),
            kata: text('Kata di catatan atau kategori'),
            dompet: text('Nama dompet'),
            urut: { type: 'STRING', enum: ['terbaru', 'terbesar'] },
            batas: { type: 'INTEGER', description: 'Jumlah baris, maksimal 50' },
          },
        },
      },
      {
        name: 'usulkan_perubahan',
        description: 'Mengusulkan penambahan, perubahan, atau penghapusan data. Belum tersimpan sampai pengguna menekan Simpan.',
        parameters: {
          type: 'OBJECT',
          properties: {
            aksi: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  aksi: { type: 'STRING', enum: [...OPS] },
                  id: text('Id data yang diubah, dihapus, disetor, atau dibayar'),
                  jenis: { type: 'STRING', enum: ['expense', 'income'] },
                  nominal: { type: 'NUMBER', description: 'Rupiah, angka murni' },
                  kategori: text('Kategori transaksi, budget, atau jadwal'),
                  catatan: text('Catatan singkat'),
                  tanggal: text('YYYY-MM-DD. Untuk tambah_rutin: jatuh tempo berikutnya. Untuk tambah_target: tenggat'),
                  dompet: text('Nama dompet; untuk transfer: dompet asal'),
                  dompet_tujuan: text('Nama dompet tujuan transfer'),
                  nama: text('Nama dompet atau target tabungan baru'),
                  frekuensi: { type: 'STRING', enum: ['weekly', 'monthly'], description: 'Untuk tambah_rutin' },
                },
                required: ['aksi'],
              },
            },
          },
          required: ['aksi'],
        },
      },
    ],
  },
];

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const lower = (v: unknown) => str(v).toLowerCase();
/** Nama bawaan cocok dalam bahasa Indonesia maupun terjemahannya (Makanan, Food). */
const sameName = (name: string, v: unknown) => !!str(v) && (name.toLowerCase() === lower(v) || (EN_DATA[name] ?? '').toLowerCase() === lower(v));
const walletName = (d: Finance, id?: string | null) => d.wallets.find((w) => w.id === id)?.name ?? 'Tunai';

function money(a: AiAction): number {
  const n = Math.round(Number(a.nominal));
  if (!Number.isFinite(n) || n <= 0 || n > 1e12) throw new Error(tr('nominal untuk {0} harus angka lebih dari 0', a.aksi));
  return n;
}

function day(v: unknown, fallback?: string): string {
  const s = str(v);
  if (!s && fallback) return fallback;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || localDate(parseDate(s)) !== s) throw new Error(tr('tanggal "{0}" tidak sah, pakai YYYY-MM-DD', s));
  return s;
}

function wallet(d: Finance, v: unknown): string {
  if (!str(v)) return DEFAULT_WALLET_ID;
  const found = d.wallets.find((w) => w.id === str(v) || sameName(w.name, v));
  if (!found) throw new Error(tr('dompet "{0}" tidak ada. Yang ada: {1}', str(v), d.wallets.map((w) => w.name).join(', ')));
  return found.id;
}

function category(v: unknown, type: 'expense' | 'income'): string {
  const list = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return list.find((k) => sameName(k, v)) ?? (str(v).slice(0, 30) || (type === 'income' ? 'Pemasukan' : 'Lainnya'));
}

function pick<T extends { id: string }>(rows: T[], a: AiAction, what: string): T {
  const row = rows.find((r) => r.id === str(a.id));
  if (!row) throw new Error(tr('{0} dengan id "{1}" tidak ditemukan', what, str(a.id)));
  return row;
}

type Row = Record<string, string | number | null>;
const restore = (table: Parameters<typeof saveRow>[0], row: object) => () => saveRow(table, row as Row);
const label = (type: 'expense' | 'income') => trName(type === 'income' ? 'pemasukan' : 'pengeluaran');
const describe = (d: Finance, t: Pick<Transaction, 'category' | 'note' | 'wallet_id' | 'date'>) =>
  [trName(t.category), t.note, trName(walletName(d, t.wallet_id)), t.date].filter(Boolean).join(' · ');

function planOne(a: AiAction, d: Finance): Plan {
  switch (a.aksi) {
    case 'tambah_transaksi': {
      const type = a.jenis === 'income' ? 'income' : 'expense';
      const row = { id: newId(), type, amount: money(a), category: category(a.kategori, type), note: str(a.catatan).slice(0, 120) || null, date: day(a.tanggal, localDate()), wallet_id: wallet(d, a.dompet) } as const;
      return {
        title: tr('Tambah {0} {1}', label(type), rupiah(row.amount)),
        detail: describe(d, row),
        run: async () => { await saveRow('transactions', row); return () => deleteTransaction(row.id); },
      };
    }
    case 'ubah_transaksi': {
      const old = pick(d.txs, a, 'transaksi');
      const type = a.jenis === 'income' || a.jenis === 'expense' ? a.jenis : old.type;
      const next: Transaction = {
        ...old,
        type,
        amount: a.nominal === undefined ? old.amount : money(a),
        category: a.kategori === undefined ? old.category : category(a.kategori, type),
        note: a.catatan === undefined ? old.note : str(a.catatan).slice(0, 120) || null,
        date: day(a.tanggal, old.date),
        wallet_id: a.dompet === undefined ? old.wallet_id : wallet(d, a.dompet),
      };
      const changes = [
        old.type !== next.type && `${label(old.type)} → ${label(next.type)}`,
        old.amount !== next.amount && `${rupiah(old.amount)} → ${rupiah(next.amount)}`,
        old.category !== next.category && `${trName(old.category)} → ${trName(next.category)}`,
        old.note !== next.note && `${old.note || tr('tanpa catatan')} → ${next.note || tr('tanpa catatan')}`,
        old.date !== next.date && `${old.date} → ${next.date}`,
        old.wallet_id !== next.wallet_id && `${trName(walletName(d, old.wallet_id))} → ${trName(walletName(d, next.wallet_id))}`,
      ].filter(Boolean);
      if (!changes.length) throw new Error(tr('ubah_transaksi tidak mengubah apa pun'));
      return {
        title: tr('Ubah {0} ({1})', old.note || old.category, old.date),
        detail: changes.join(' · '),
        run: async () => { await saveRow('transactions', next as unknown as Row); return restore('transactions', old); },
      };
    }
    case 'hapus_transaksi': {
      const old = pick(d.txs, a, 'transaksi');
      return {
        title: tr('Hapus {0} {1}', label(old.type), rupiah(old.amount)),
        detail: describe(d, old),
        danger: true,
        run: async () => { await deleteTransaction(old.id); return restore('transactions', old); },
      };
    }
    case 'transfer': {
      const row = { id: newId(), from_wallet_id: wallet(d, a.dompet), to_wallet_id: wallet(d, a.dompet_tujuan), amount: money(a), date: day(a.tanggal, localDate()) };
      if (row.from_wallet_id === row.to_wallet_id) throw new Error(tr('dompet asal dan tujuan transfer harus berbeda'));
      return {
        title: tr('Transfer {0}', rupiah(row.amount)),
        detail: `${trName(walletName(d, row.from_wallet_id))} → ${trName(walletName(d, row.to_wallet_id))} · ${row.date}`,
        run: async () => { await saveRow('transfers', row); return () => removeRow('transfers', row.id); },
      };
    }
    case 'atur_budget': {
      const name = category(a.kategori, 'expense');
      const id = `budget-${name}`;
      const old = d.budgets.find((b) => b.id === id);
      const amount = money(a);
      return {
        title: tr('Budget {0} {1} per bulan', name, rupiah(amount)),
        detail: old ? tr('Sebelumnya {0}', rupiah(old.amount)) : tr('Budget baru'),
        run: async () => { await saveRow('budgets', { id, category: name, amount }); return old ? restore('budgets', old) : () => removeRow('budgets', id); },
      };
    }
    case 'hapus_budget': {
      const old = d.budgets.find((b) => b.id === str(a.id) || sameName(b.category, a.kategori));
      if (!old) throw new Error(tr('budget yang mau dihapus tidak ditemukan'));
      return {
        title: tr('Hapus budget {0}', old.category),
        detail: rupiah(old.amount),
        danger: true,
        run: async () => { await removeRow('budgets', old.id); return restore('budgets', old); },
      };
    }
    case 'tambah_target': {
      const title = str(a.nama).slice(0, 60);
      if (!title) throw new Error(tr('nama target tabungan wajib diisi'));
      const row = { id: newId(), title, target_amount: money(a), source: 'Cash', target_date: str(a.tanggal) ? day(a.tanggal) : null, frequency: null, notes: null };
      return {
        title: tr('Target tabungan {0}', title),
        detail: row.target_date ? tr('{0} · sampai {1}', rupiah(row.target_amount), row.target_date) : rupiah(row.target_amount),
        run: async () => { await saveRow('saving_goals', row); return () => deleteSavingGoal(row.id); },
      };
    }
    case 'hapus_target': {
      const { current_amount, ...old } = pick(d.goals, a, 'target tabungan');
      const records = d.records.filter((r) => r.saving_goal_id === old.id);
      return {
        title: tr('Hapus target {0}', old.title),
        detail: tr('Terkumpul {0}, kembali ke saldo Tunai', rupiah(current_amount)),
        danger: true,
        run: async () => {
          await deleteSavingGoal(old.id);
          return async () => {
            await saveRow('saving_goals', old as SavingGoal as unknown as Row);
            for (const r of records) await saveRow('saving_records', r as unknown as Row);
          };
        },
      };
    }
    case 'setor_tabungan': {
      const goal = pick(d.goals, a, 'target tabungan');
      const row = { id: newId(), saving_goal_id: goal.id, amount: money(a), date: day(a.tanggal, localDate()) };
      // Aturannya sama dengan setoran manual di layar Tabungan.
      const remaining = goal.target_amount - goal.current_amount;
      if (row.amount > d.balance) throw new Error(tr('saldo hanya {0}, tidak cukup untuk setoran ini', rupiah(d.balance)));
      if (row.amount > remaining) throw new Error(tr('setoran melebihi sisa target ({0})', rupiah(remaining)));
      return {
        title: tr('Setor {0} ke {1}', rupiah(row.amount), goal.title),
        detail: tr('Dari Tunai · terkumpul jadi {0} dari {1}', rupiah(goal.current_amount + row.amount), rupiah(goal.target_amount)),
        run: async () => { await saveRow('saving_records', row); return () => deleteSavingRecord(row.id); },
      };
    }
    case 'tambah_rutin': {
      const type = a.jenis === 'income' ? 'income' : 'expense';
      const next_date = day(a.tanggal);
      const row = {
        id: newId(), type, amount: money(a), category: category(a.kategori, type), note: str(a.catatan || a.nama).slice(0, 60) || null, wallet_id: wallet(d, a.dompet),
        frequency: a.frekuensi === 'weekly' ? 'weekly' : 'monthly', next_date, anchor_day: parseDate(next_date).getDate(),
      };
      return {
        title: tr('Jadwal {0} {1}', row.note || row.category, rupiah(row.amount)),
        detail: tr('{0} · mulai {1} · {2}', row.frequency === 'weekly' ? 'Mingguan' : 'Bulanan', next_date, walletName(d, row.wallet_id)),
        run: async () => { await saveRow('recurring', row); return () => removeRow('recurring', row.id); },
      };
    }
    case 'bayar_rutin': {
      const old: Recurring = pick(d.recurring, a, 'jadwal rutin');
      const tx = { id: newId(), type: old.type, amount: old.amount, category: old.category, note: old.note, date: day(a.tanggal, localDate()), wallet_id: old.wallet_id };
      const next = nextDate(old.next_date, old.frequency, old.anchor_day);
      return {
        title: tr(old.type === 'income' ? 'Terima {0} {1}' : 'Bayar {0} {1}', old.note || old.category, rupiah(old.amount)),
        detail: tr('{0} · jadwal berikutnya {1}', walletName(d, old.wallet_id), next),
        run: async () => {
          await saveRow('transactions', tx);
          await saveRow('recurring', { ...old, next_date: next } as unknown as Row);
          return async () => { await deleteTransaction(tx.id); await saveRow('recurring', old as unknown as Row); };
        },
      };
    }
    case 'hapus_rutin': {
      const old = pick(d.recurring, a, 'jadwal rutin');
      return {
        title: tr('Hapus jadwal {0}', old.note || old.category),
        detail: `${rupiah(old.amount)} · ${old.next_date}`,
        danger: true,
        run: async () => { await removeRow('recurring', old.id); return restore('recurring', old); },
      };
    }
    case 'tambah_dompet': {
      const name = str(a.nama).slice(0, 30);
      if (!name) throw new Error(tr('nama dompet wajib diisi'));
      if (d.wallets.some((w) => w.name.toLowerCase() === name.toLowerCase())) throw new Error(tr('dompet "{0}" sudah ada', name));
      const row = { id: newId(), name, initial_balance: a.nominal === undefined || Number(a.nominal) === 0 ? 0 : money(a) };
      return {
        title: tr('Tambah dompet {0}', name),
        detail: tr('Saldo awal {0}', rupiah(row.initial_balance)),
        run: async () => { await saveRow('wallets', row); return () => removeRow('wallets', row.id); },
      };
    }
    default:
      throw new Error(tr('aksi "{0}" tidak dikenal', String((a as { aksi?: unknown }).aksi)));
  }
}

/** Memeriksa usulan terhadap data terbaru. Melempar galat yang bisa dibaca AI maupun pengguna. */
export function planActions(raw: unknown, data: Finance): Plan[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new Error(tr('daftar aksi kosong'));
  if (raw.length > MAX_ACTIONS) throw new Error(tr('maksimal {0} perubahan sekali usul', MAX_ACTIONS));
  // Dua perubahan pada data yang sama saling menimpa; setoran boleh berulang.
  const seen = new Set<string>();
  for (const a of raw as AiAction[]) {
    const id = a?.aksi === 'setor_tabungan' ? '' : a?.aksi?.endsWith('_budget') ? `budget:${lower(a.kategori) || str(a.id)}` : str(a?.id);
    if (id && seen.has(id)) throw new Error(tr('data "{0}" diubah lebih dari sekali dalam satu usulan', id));
    if (id) seen.add(id);
  }
  return raw.map((a) => planOne(a as AiAction, data));
}

/** Menjalankan semua langkah. Kalau satu gagal, langkah yang sudah jalan dikembalikan. */
export async function runPlan(plan: Plan[]): Promise<Undo> {
  const undos: Undo[] = [];
  const undoAll = async () => {
    for (const undo of [...undos].reverse()) await undo();
  };
  try {
    for (const step of plan) undos.push(await step.run());
  } catch (error) {
    await undoAll();
    throw error;
  }
  return undoAll;
}

const brief = (d: Finance, t: Transaction) => ({ id: t.id, tanggal: t.date, jenis: t.type, nominal: t.amount, kategori: t.category, catatan: t.note, dompet: walletName(d, t.wallet_id) });

/** Jawaban untuk alat `cari_transaksi`. */
export function searchTransactions(args: Record<string, unknown>, d: Finance) {
  const word = lower(args.kata);
  const found = d.txs.filter(
    (t) =>
      (!str(args.dari) || t.date >= str(args.dari)) &&
      (!str(args.sampai) || t.date <= str(args.sampai)) &&
      (!args.jenis || t.type === args.jenis) &&
      (!str(args.kategori) || sameName(t.category, args.kategori)) &&
      (!str(args.dompet) || sameName(walletName(d, t.wallet_id), args.dompet)) &&
      (!word || `${t.note ?? ''} ${t.category}`.toLowerCase().includes(word)),
  );
  const total = (type: string) => found.reduce((s, t) => (t.type === type ? s + t.amount : s), 0);
  const sorted = args.urut === 'terbesar' ? [...found].sort((a, b) => b.amount - a.amount) : found;
  const limit = Math.min(50, Math.max(1, Math.round(Number(args.batas)) || 20));
  return { jumlah_cocok: found.length, total_masuk: total('income'), total_keluar: total('expense'), transaksi: sorted.slice(0, limit).map((t) => brief(d, t)) };
}

/** Ringkasan data yang selalu ikut dikirim bersama pesan. */
export function describeFinance(d: Finance, dailyLimit: number, now = new Date()) {
  const month = (date: Date) => {
    const s = monthSummary(d.txs, monthKey(date));
    return { masuk: s.income, keluar: s.expense, keluar_per_kategori: s.byCategory };
  };
  return {
    hari_ini: localDate(now),
    batas_harian: dailyLimit || null,
    saldo_total: d.balance,
    dompet: d.wallets.map((w) => ({ nama: w.name, saldo: d.balances[w.id] ?? 0 })),
    bulan_ini: month(now),
    bulan_lalu: month(shiftMonth(now, -1)),
    budget_bulanan: d.budgets.map((b) => ({ id: b.id, kategori: b.category, batas: b.amount })),
    jadwal_rutin: d.recurring.map((r) => ({ id: r.id, nama: r.note || r.category, jenis: r.type, nominal: r.amount, frekuensi: r.frequency, berikutnya: r.next_date })),
    target_tabungan: d.goals.map((g) => ({ id: g.id, nama: g.title, terkumpul: g.current_amount, target: g.target_amount, tenggat: g.target_date })),
    transaksi_terbaru: d.txs.slice(0, 10).map((t) => brief(d, t)),
    jumlah_transaksi: d.txs.length,
  };
}
