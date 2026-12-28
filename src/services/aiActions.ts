import { DEFAULT_WALLET_ID, monthKey, dueDays, firstDue, monthSummary, nextDate, scheduleLabel, shiftMonth } from '../lib/finance';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, localDate, newId, parseDate, rupiah } from '../lib/format';
import type { Recurring, SavingGoal, Transaction, WishItem } from '../types';
import type { Finance } from './financeData';
import { deleteSavingGoal, deleteSavingRecord, deleteTransaction, removeRow, saveRow } from './localDb';
import { EN_DATA } from '../lib/en';
import { tr, trName } from '../lib/i18n';
import { findUrl } from '../lib/shopPage';
import { recordRecurring, saveTransfer } from './recurring';

// Jembatan antara OmniAI dan data lokal. AI hanya boleh mengusulkan: setiap usulan diperiksa
// di sini, ditampilkan ke pengguna, dan baru dijalankan setelah pengguna menekan Simpan.

const OPS = [
  'tambah_transaksi', 'ubah_transaksi', 'hapus_transaksi', 'transfer', 'hapus_transfer',
  'atur_budget', 'hapus_budget',
  'tambah_target', 'ubah_target', 'hapus_target', 'setor_tabungan', 'hapus_setoran',
  'tambah_rutin', 'ubah_rutin', 'bayar_rutin', 'hapus_rutin',
  'tambah_dompet', 'ubah_dompet', 'hapus_dompet',
  'tambah_wishlist', 'ubah_wishlist', 'hapus_wishlist',
] as const;
const MAX_ACTIONS = 20;

export type AiAction = Record<string, unknown> & { aksi: (typeof OPS)[number] };
type Undo = () => Promise<unknown>;
export type Step = { title: string; detail: string; danger?: boolean };
type Plan = Step & { run: () => Promise<Undo> };

/** Halaman tempat hasil sebuah aksi bisa dilihat. */
export function actionPage(aksi: string): { name: string; path: string } {
  if (aksi.endsWith('_budget')) return { name: 'Budget', path: '/finance/budget' };
  if (aksi.endsWith('_rutin') && aksi !== 'bayar_rutin') return { name: 'Transaksi rutin', path: '/finance/recurring' };
  if (/_target$|_tabungan$|_setoran$/.test(aksi)) return { name: 'Tabungan', path: '/finance/saving' };
  if (aksi.endsWith('_wishlist')) return { name: 'Wishlist', path: '/finance/wishlist' };
  if (/_dompet$|transfer$/.test(aksi)) return { name: 'Dompet', path: '/finance/wallets' };
  return { name: 'Riwayat', path: '/finance/history' };
}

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
                  aksi: {
                    type: 'STRING',
                    enum: [...OPS],
                    description: 'atur_budget: membuat atau mengubah batas belanja bulanan per kategori (budget, anggaran, jatah). tambah_rutin dan ubah_rutin: hanya tagihan atau pemasukan yang berulang di tanggal atau hari tertentu (kos, wifi, gaji), atau pindah dana berulang ke dompet lain (DCA, jenis transfer); bukan untuk budget. tambah_wishlist: barang yang ingin dibeli nanti.',
                  },
                  id: text('Id data yang diubah, dihapus, disetor, atau dibayar'),
                  jenis: { type: 'STRING', enum: ['expense', 'income', 'transfer'], description: 'transfer hanya untuk tambah_rutin dan ubah_rutin' },
                  nominal: { type: 'NUMBER', description: 'Rupiah, angka murni' },
                  kategori: text('Kategori transaksi, budget, atau jadwal'),
                  catatan: text('Catatan singkat'),
                  tanggal: text('YYYY-MM-DD. Untuk tambah_rutin dan ubah_rutin: jatuh tempo berikutnya. Untuk target: tenggat'),
                  dompet: text('Nama dompet; untuk transfer: dompet asal'),
                  dompet_tujuan: text('Nama dompet tujuan transfer'),
                  biaya: { type: 'NUMBER', description: 'Untuk transfer: potongan broker atau admin, bagian dari nominal' },
                  hari: { type: 'ARRAY', items: { type: 'INTEGER' }, description: 'Untuk jadwal rutin: hari 1 (Senin) sampai 7 (Minggu) kalau weekly, atau tanggal 1 sampai 31 kalau monthly. Boleh beberapa dalam satu jadwal' },
                  tautan: text('Tautan toko untuk wishlist'),
                  nama: text('Nama dompet, target tabungan, jadwal rutin, atau barang wishlist'),
                  frekuensi: { type: 'STRING', enum: ['weekly', 'monthly'], description: 'Untuk tambah_rutin dan ubah_rutin' },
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
const kind = (type: Recurring['type']) => (type === 'transfer' ? tr('Pindah dana') : label(type));
const describe = (d: Finance, t: Pick<Transaction, 'category' | 'note' | 'wallet_id' | 'date'>) =>
  [trName(t.category), t.note, trName(walletName(d, t.wallet_id)), t.date].filter(Boolean).join(' · ');

/** Hari jadwal dari AI (1 = Senin sampai 7 = Minggu, atau tanggal). Null kalau tidak disebut. */
function picks(v: unknown, frequency: string): number[] | null {
  if (!Array.isArray(v) || !v.length) return null;
  const max = frequency === 'weekly' ? 7 : 31;
  const list = [...new Set(v.map(Number))];
  if (list.some((n) => !Number.isInteger(n) || n < 1 || n > max)) throw new Error(tr('hari jadwal harus 1 sampai {0}', max));
  return frequency === 'weekly' ? list.map((n) => n % 7) : list;
}

function fee(a: AiAction, amount: number, old = 0): number {
  const n = a.biaya === undefined ? old : Math.round(Number(a.biaya));
  if (!(n >= 0 && n < amount)) throw new Error(tr('Potongan harus lebih kecil dari nominalnya.'));
  return n;
}

/** Dompet tujuan jadwal pindah dana. */
function target(d: Finance, v: unknown, from: string | null, old?: string | null): string {
  const to = str(v) ? wallet(d, v) : old;
  if (!to) throw new Error(tr('dompet tujuan wajib diisi'));
  if (to === from) throw new Error(tr('dompet asal dan tujuan transfer harus berbeda'));
  return to;
}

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
      const cut = fee(a, row.amount);
      if (row.from_wallet_id === row.to_wallet_id) throw new Error(tr('dompet asal dan tujuan transfer harus berbeda'));
      return {
        title: tr('Transfer {0}', rupiah(row.amount)),
        detail: `${trName(walletName(d, row.from_wallet_id))} → ${trName(walletName(d, row.to_wallet_id))} · ${cut ? `${tr('Potongan')} ${rupiah(cut)} · ` : ''}${row.date}`,
        run: () => saveTransfer({ from: row.from_wallet_id, to: row.to_wallet_id, amount: row.amount, fee: cut, date: row.date }),
      };
    }
    case 'hapus_transfer': {
      const old = pick(d.transfers, a, 'transfer');
      return {
        title: tr('Hapus transfer {0}', rupiah(old.amount)),
        detail: `${trName(walletName(d, old.from_wallet_id))} → ${trName(walletName(d, old.to_wallet_id))} · ${old.date}`,
        danger: true,
        run: async () => { await removeRow('transfers', old.id); return restore('transfers', old); },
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
    case 'ubah_target': {
      const { current_amount, ...old } = pick(d.goals, a, 'target tabungan');
      const next = {
        ...old,
        title: str(a.nama).slice(0, 60) || old.title,
        target_amount: a.nominal === undefined ? old.target_amount : money(a),
        target_date: str(a.tanggal) ? day(a.tanggal) : old.target_date,
      };
      if (next.target_amount < current_amount) throw new Error(tr('target tidak boleh di bawah uang yang sudah terkumpul ({0})', rupiah(current_amount)));
      const changes = [
        old.title !== next.title && `${old.title} → ${next.title}`,
        old.target_amount !== next.target_amount && `${rupiah(old.target_amount)} → ${rupiah(next.target_amount)}`,
        old.target_date !== next.target_date && `${old.target_date ?? '-'} → ${next.target_date}`,
      ].filter(Boolean);
      if (!changes.length) throw new Error(tr('{0} tidak mengubah apa pun', a.aksi));
      return {
        title: tr('Ubah target {0}', old.title),
        detail: changes.join(' · '),
        run: async () => { await saveRow('saving_goals', next as unknown as Row); return restore('saving_goals', old); },
      };
    }
    case 'hapus_setoran': {
      const old = pick(d.records, a, 'setoran');
      return {
        title: tr('Hapus setoran {0}', rupiah(old.amount)),
        detail: `${d.goals.find((g) => g.id === old.saving_goal_id)?.title ?? '-'} · ${old.date}`,
        danger: true,
        run: async () => { await deleteSavingRecord(old.id); return restore('saving_records', old); },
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
      const type = a.jenis === 'income' || a.jenis === 'transfer' ? a.jenis : 'expense';
      const frequency = a.frekuensi === 'weekly' ? 'weekly' : 'monthly';
      const days = picks(a.hari, frequency);
      const next_date = days ? firstDue(frequency, days, day(a.tanggal, localDate())) : day(a.tanggal);
      const from = wallet(d, a.dompet);
      const amount = money(a);
      const moving = type === 'transfer';
      const row = {
        id: newId(), type, amount, category: moving ? 'Transfer' : category(a.kategori, type), to_wallet_id: moving ? target(d, a.dompet_tujuan, from) : null, fee: moving ? fee(a, amount) : 0, days: days?.join(',') ?? null, auto: 0, note: str(a.catatan || a.nama).slice(0, 60) || null, wallet_id: from,
        frequency, next_date, anchor_day: frequency === 'monthly' && days ? days[0]! : parseDate(next_date).getDate(),
      } as const;
      return {
        title: tr('Jadwal {0} {1}', row.note || row.category, rupiah(row.amount)),
        detail: tr('{0} · mulai {1} · {2}', scheduleLabel(row), next_date, moving ? `${trName(walletName(d, from))} → ${trName(walletName(d, row.to_wallet_id))}` : trName(walletName(d, from))),
        run: async () => { await saveRow('recurring', row); return () => removeRow('recurring', row.id); },
      };
    }
    case 'ubah_rutin': {
      const old: Recurring = pick(d.recurring, a, 'jadwal rutin');
      const type = a.jenis === 'income' || a.jenis === 'expense' || a.jenis === 'transfer' ? a.jenis : old.type;
      const frequency = a.frekuensi === 'weekly' || a.frekuensi === 'monthly' ? a.frekuensi : old.frequency;
      const days = picks(a.hari, frequency);
      const next_date = days ? firstDue(frequency, days, day(a.tanggal, localDate())) : day(a.tanggal, old.next_date);
      const moved = !!str(a.tanggal) || frequency !== old.frequency;
      const amount = a.nominal === undefined ? old.amount : money(a);
      const from = a.dompet === undefined ? old.wallet_id : wallet(d, a.dompet);
      const next: Recurring = {
        ...old,
        type,
        amount,
        category: type === 'transfer' ? 'Transfer' : a.kategori === undefined ? old.category : category(a.kategori, type),
        to_wallet_id: type === 'transfer' ? target(d, a.dompet_tujuan, from, old.to_wallet_id) : null,
        fee: type === 'transfer' ? fee(a, amount, old.fee ?? 0) : 0,
        days: days?.join(',') ?? (moved ? null : old.days ?? null),
        note: str(a.catatan || a.nama).slice(0, 60) || old.note,
        wallet_id: from,
        frequency,
        next_date,
        anchor_day: frequency === 'monthly' && days ? days[0]! : moved ? parseDate(next_date).getDate() : old.anchor_day,
      };
      const changes = [
        old.type !== next.type && `${kind(old.type)} → ${kind(next.type)}`,
        old.amount !== next.amount && `${rupiah(old.amount)} → ${rupiah(next.amount)}`,
        old.category !== next.category && `${trName(old.category)} → ${trName(next.category)}`,
        (old.to_wallet_id ?? null) !== next.to_wallet_id && next.to_wallet_id && `${tr('Ke')} ${trName(walletName(d, next.to_wallet_id))}`,
        (old.fee ?? 0) !== next.fee && `${tr('Potongan')} ${rupiah(next.fee ?? 0)}`,
        old.note !== next.note && `${old.note || tr('tanpa catatan')} → ${next.note}`,
        old.wallet_id !== next.wallet_id && `${trName(walletName(d, old.wallet_id))} → ${trName(walletName(d, next.wallet_id))}`,
        scheduleLabel(old) !== scheduleLabel(next) && `${scheduleLabel(old)} → ${scheduleLabel(next)}`,
        old.next_date !== next.next_date && `${old.next_date} → ${next.next_date}`,
      ].filter(Boolean);
      if (!changes.length) throw new Error(tr('{0} tidak mengubah apa pun', a.aksi));
      return {
        title: tr('Ubah jadwal {0}', old.note || old.category),
        detail: changes.join(' · '),
        run: async () => { await saveRow('recurring', next as unknown as Row); return restore('recurring', old); },
      };
    }
    case 'bayar_rutin': {
      const old: Recurring = pick(d.recurring, a, 'jadwal rutin');
      const date = day(a.tanggal, localDate());
      return {
        title: tr({ income: 'Terima {0} {1}', expense: 'Bayar {0} {1}', transfer: 'Pindahkan {0} {1}' }[old.type], old.note || old.category, rupiah(old.amount)),
        detail: tr('{0} · jadwal berikutnya {1}', walletName(d, old.wallet_id), nextDate(old)),
        run: () => recordRecurring(old, d.wallets, date),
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
    case 'ubah_dompet': {
      const old = pick(d.wallets, a, 'dompet');
      const next = {
        ...old,
        name: str(a.nama).slice(0, 30) || old.name,
        initial_balance: a.nominal === undefined ? old.initial_balance : Number(a.nominal) === 0 ? 0 : money(a),
      };
      if (next.name === old.name && next.initial_balance === old.initial_balance) throw new Error(tr('{0} tidak mengubah apa pun', a.aksi));
      return {
        title: tr('Ubah dompet {0}', old.name),
        detail: [next.name !== old.name && `${old.name} → ${next.name}`, next.initial_balance !== old.initial_balance && `${rupiah(old.initial_balance)} → ${rupiah(next.initial_balance)}`].filter(Boolean).join(' · '),
        run: async () => { await saveRow('wallets', next as unknown as Row); return restore('wallets', old); },
      };
    }
    case 'hapus_dompet': {
      const old = pick(d.wallets, a, 'dompet');
      if (old.id === DEFAULT_WALLET_ID) throw new Error(tr('dompet Tunai tidak bisa dihapus'));
      return {
        title: tr('Hapus dompet {0}', old.name),
        detail: tr('Transaksinya dipindah ke Tunai. Saldo awal dompet ini tidak ikut dipindah.'),
        danger: true,
        run: async () => { await removeRow('wallets', old.id); return restore('wallets', old); },
      };
    }
    case 'tambah_wishlist': {
      const title = str(a.nama).slice(0, 120);
      if (!title) throw new Error(tr('nama barang wajib diisi'));
      const row = { id: newId(), title, url: findUrl(str(a.tautan)) || null, price: a.nominal === undefined ? 0 : money(a), old_price: null, image: null, note: str(a.catatan).slice(0, 200) || null, checked_at: null, bought: 0 };
      return {
        title: tr('Wishlist {0}', title),
        detail: [row.price ? rupiah(row.price) : tr('Harga belum diisi'), row.note].filter(Boolean).join(' · '),
        run: async () => { await saveRow('wishlist', row); return () => removeRow('wishlist', row.id); },
      };
    }
    case 'ubah_wishlist': {
      const old = pick(d.wishlist, a, 'wishlist');
      const next: WishItem = { ...old, title: str(a.nama).slice(0, 120) || old.title, price: a.nominal === undefined ? old.price : money(a), note: a.catatan === undefined ? old.note : str(a.catatan).slice(0, 200) || null, url: findUrl(str(a.tautan)) || old.url };
      const changes = [
        old.title !== next.title && `${old.title} → ${next.title}`,
        old.price !== next.price && `${rupiah(old.price)} → ${rupiah(next.price)}`,
        old.note !== next.note && `${old.note || tr('tanpa catatan')} → ${next.note || tr('tanpa catatan')}`,
        old.url !== next.url && next.url,
      ].filter(Boolean);
      if (!changes.length) throw new Error(tr('{0} tidak mengubah apa pun', a.aksi));
      return {
        title: tr('Ubah wishlist {0}', old.title),
        detail: changes.join(' · '),
        run: async () => { await saveRow('wishlist', next as unknown as Row); return restore('wishlist', old); },
      };
    }
    case 'hapus_wishlist': {
      const old = pick(d.wishlist, a, 'wishlist');
      return {
        title: tr('Hapus wishlist {0}', old.title),
        detail: rupiah(old.price),
        danger: true,
        run: async () => { await removeRow('wishlist', old.id); return restore('wishlist', old); },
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
    dompet: d.wallets.map((w) => ({ id: w.id, nama: w.name, saldo: d.balances[w.id] ?? 0, ...(w.invest && { investasi: true }) })),
    transfer_terbaru: d.transfers.slice(-10).map((t) => ({ id: t.id, dari: walletName(d, t.from_wallet_id), ke: walletName(d, t.to_wallet_id), nominal: t.amount, tanggal: t.date })),
    setoran_terbaru: d.records.slice(-10).map((r) => ({ id: r.id, target_id: r.saving_goal_id, nominal: r.amount, tanggal: r.date })),
    bulan_ini: month(now),
    bulan_lalu: month(shiftMonth(now, -1)),
    budget_bulanan: d.budgets.map((b) => ({ id: b.id, kategori: b.category, batas: b.amount })),
    jadwal_rutin: d.recurring.map((r) => ({ id: r.id, nama: r.note || r.category, jenis: r.type, nominal: r.amount, frekuensi: r.frequency, hari: dueDays(r).map((n) => (r.frequency === 'weekly' ? n || 7 : n)), berikutnya: r.next_date, ...(r.type === 'transfer' && { dari: walletName(d, r.wallet_id), ke: walletName(d, r.to_wallet_id), biaya: r.fee ?? 0 }) })),
    wishlist: d.wishlist.filter((w) => !w.bought).slice(0, 30).map((w) => ({ id: w.id, nama: w.title, harga: w.price || null, catatan: w.note })),
    target_tabungan: d.goals.map((g) => ({ id: g.id, nama: g.title, terkumpul: g.current_amount, target: g.target_amount, tenggat: g.target_date })),
    transaksi_terbaru: d.txs.slice(0, 10).map((t) => brief(d, t)),
    jumlah_transaksi: d.txs.length,
  };
}
