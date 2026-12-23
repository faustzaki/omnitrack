// Data contoh untuk mencoba aplikasi. Semua baris bisa dihapus lagi lewat removeDummyData().
import {
  deleteChatMessage,
  deleteSavingGoal,
  getChatHistory,
  insertChatMessage,
  deleteTransaction,
  getSavingGoalsByUser,
  getTransactionsByUser,
  insertSavingGoal,
  insertSavingRecord,
  insertTransaction,
  listRows,
  removeRow,
  saveRow,
} from './localDb';
import { DEFAULT_WALLET_ID } from '../lib/finance';
import { localDate } from '../lib/format';
import { useSettingsStore } from '../stores/settingsStore';
import type { Budget, Recurring, Transfer, Wallet } from '../types';

const USER = 'default-user';
const PREFIX = 'dummy-';
/** Budget memakai id `budget-<kategori>` seperti aplikasi, jadi ditandai lewat created_at. */
const BUDGET_MARK = '2000-01-01T00:00:00.000Z';

export const isDummy = (row: { id: string }) => row.id.startsWith(PREFIX);

export async function hasDummyData() {
  return (await getTransactionsByUser(USER)).some(isDummy);
}

/** Mengisi tiga bulan terakhir (sampai hari ini). Mengembalikan jumlah transaksi. */
export async function seedDummyData() {
  const stamp = Date.now().toString(36);
  let seq = 0;
  const id = () => `${PREFIX}${stamp}-${seq++}`;
  const now = new Date();
  const today = localDate(now);

  const bca = id();
  const gopay = id();
  await saveRow('wallets', { id: bca, name: 'BCA', initial_balance: 2000000 });
  await saveRow('wallets', { id: gopay, name: 'GoPay', initial_balance: 150000 });

  let count = 0;
  const tx = async (type: 'income' | 'expense', amount: number, category: string, note: string, wallet_id: string, date: string) => {
    await insertTransaction({ id: id(), user_id: USER, type, amount, category, note, date, wallet_id });
    count++;
  };

  // Variasi tetap (bukan acak) supaya hasilnya sama setiap kali diisi.
  const pick = <V,>(list: V[], n: number) => list[n % list.length]!;
  const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  for (let d = start, n = 0; localDate(d) <= today; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), n++) {
    const date = localDate(d);
    const day = d.getDate();

    if (day === 1) {
      await tx('income', 2500000, 'Uang Saku', 'Kiriman bulanan', bca, date);
      await saveRow('transfers', { id: id(), from_wallet_id: bca, to_wallet_id: DEFAULT_WALLET_ID, amount: 1200000, date });
      await saveRow('transfers', { id: id(), from_wallet_id: bca, to_wallet_id: gopay, amount: 700000, date });
    }
    if (day === 15) await tx('income', 900000, 'Usaha', 'Proyek desain', bca, date);
    if (day === 5) await tx('expense', 800000, 'Tagihan', 'Bayar kos', bca, date);
    if (day === 10) await tx('expense', 150000, 'Tagihan', 'Wifi', bca, date);

    await tx('expense', pick([15000, 22000, 18000, 30000, 12000], n), 'Makanan', pick(['Makan siang', 'Nasi goreng', 'Ayam geprek', 'Makan malam', 'Kopi'], n), pick([DEFAULT_WALLET_ID, gopay], n), date);
    if (n % 2 === 0) await tx('expense', pick([10000, 18000, 25000], n), 'Transport', pick(['Ojek online', 'Bensin', 'Parkir'], n), pick([gopay, DEFAULT_WALLET_ID], n / 2), date);
    if (n % 7 === 3) await tx('expense', pick([95000, 140000, 75000], n), 'Belanja', 'Belanja mingguan', bca, date);
    if (n % 9 === 4) await tx('expense', pick([50000, 85000, 60000], n), 'Hiburan', pick(['Nonton', 'Langganan musik', 'Nongkrong'], n), gopay, date);
    if (n % 23 === 8) await tx('expense', 65000, 'Kuliah', 'Print dan buku', DEFAULT_WALLET_ID, date);
    if (n % 31 === 17) await tx('expense', 45000, 'Kesehatan', 'Obat', DEFAULT_WALLET_ID, date);
  }

  const existing = await listRows<Budget>('budgets');
  for (const [category, amount] of [['Makanan', 800000], ['Transport', 300000], ['Belanja', 500000], ['Hiburan', 200000]] as const) {
    if (existing.some((b) => b.category === category)) continue;
    await saveRow('budgets', { id: `budget-${category}`, category, amount, created_at: BUDGET_MARK });
  }

  const nextMonth = (day: number) => localDate(new Date(now.getFullYear(), now.getMonth() + 1, day));
  for (const [type, amount, category, note, day] of [
    ['expense', 800000, 'Tagihan', 'Bayar kos', 5],
    ['expense', 150000, 'Tagihan', 'Wifi', 10],
    ['income', 2500000, 'Uang Saku', 'Kiriman bulanan', 1],
  ] as const) {
    await saveRow('recurring', { id: id(), type, amount, category, note, wallet_id: bca, frequency: 'monthly', next_date: nextMonth(day), anchor_day: day });
  }

  for (const [title, target, deposit, times] of [
    ['Laptop baru', 8000000, 400000, 3],
    ['Liburan akhir semester', 2000000, 200000, 2],
  ] as const) {
    const goal = id();
    await insertSavingGoal({ id: goal, user_id: USER, title, target_amount: target, source: 'Cash', target_date: null, frequency: 'Bulanan' });
    for (let i = 0; i < times; i++) {
      await insertSavingRecord({ id: id(), user_id: USER, saving_goal_id: goal, amount: deposit, date: localDate(new Date(now.getFullYear(), now.getMonth() - i, 1)) });
    }
  }

  return count;
}

/** Obrolan tiruan untuk menguji tampilan jawaban AI tanpa memanggil Gemini. */
export async function seedDummyChat() {
  if ((await getChatHistory(500)).some(isDummy)) return false;
  const stamp = Date.now().toString(36);
  const draft = JSON.stringify({ action: 'record_transaction', data: { type: 'expense', amount: 25000, category: 'Makanan', note: 'Makan siang' } });
  const script: [sender: 'user' | 'ai', text: string, preview?: string][] = [
    ['user', 'Analisa pengeluaranku bulan ini'],
    ['ai', 'Ini ringkasan bulan ini:\n\n- **Tagihan** paling besar, sekitar 43% dari total.\n- **Makanan** di urutan kedua, rata-rata Rp 20 ribuan per hari.\n- **Hiburan** sudah mendekati batas budget.\n\nSaran: tahan jajan hiburan sampai akhir bulan, sisanya masih aman.'],
    ['user', 'Buatkan rencana budget'],
    ['ai', 'Dari pemasukan **Rp 3.400.000**, coba pembagian ini:\n\n- Kebutuhan (kos, wifi, makan): **Rp 1.800.000**\n- Transport dan kuliah: **Rp 450.000**\n- Hiburan dan belanja: **Rp 500.000**\n- Tabungan: **Rp 650.000**\n\nPindahkan uang tabungan di awal bulan supaya tidak terpakai.'],
    ['user', 'Tips berhemat'],
    ['ai', 'Tiga hal kecil yang terasa:\n\n- Bawa botol minum, kopi cukup dua kali seminggu.\n- Gabungkan belanja mingguan dalam satu kali jalan.\n- Cek langganan yang jarang dipakai.'],
    ['user', 'catat makan siang 25rb'],
    ['ai', 'Cek draf transaksi berikut:', draft],
  ];
  for (const [i, [sender, text, preview]] of script.entries()) {
    await insertChatMessage({ session_id: `${PREFIX}chat`, id: `${PREFIX}chat-${stamp}-${i}`, sender, text, is_preview: preview ? 1 : 0, preview_data: preview ?? null });
    // Urutan chat memakai waktu simpan, jadi beri jarak.
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  useSettingsStore.getState().setChatSession(`${PREFIX}chat`);
  return true;
}

export async function removeDummyData() {
  for (const m of (await getChatHistory(500)).filter(isDummy)) await deleteChatMessage(m.id);
  for (const t of (await getTransactionsByUser(USER)).filter(isDummy)) await deleteTransaction(t.id);
  for (const g of (await getSavingGoalsByUser(USER)).filter(isDummy)) await deleteSavingGoal(g.id);
  for (const r of (await listRows<Transfer>('transfers')).filter(isDummy)) await removeRow('transfers', r.id);
  for (const r of (await listRows<Recurring>('recurring')).filter(isDummy)) await removeRow('recurring', r.id);
  for (const b of (await listRows<Budget>('budgets')).filter((b) => b.created_at === BUDGET_MARK)) await removeRow('budgets', b.id);
  for (const w of (await listRows<Wallet>('wallets')).filter(isDummy)) await removeRow('wallets', w.id);
}
