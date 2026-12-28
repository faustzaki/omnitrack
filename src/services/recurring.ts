// Mencatat pindah dana dan jadwal rutin. Dipakai layar, OmniAI, dan pencatatan otomatis.
import { nextDate } from '../lib/finance';
import { localDate, newId, rupiah } from '../lib/format';
import { tr } from '../lib/i18n';
import type { Recurring, Wallet } from '../types';
import { deleteTransaction, removeRow, saveRow } from './localDb';

export type Undo = () => Promise<unknown>;

/** Kategori untuk potongan broker dan biaya admin. */
export const FEE_CATEGORY = 'Biaya admin';

/**
 * Dompet asal berkurang `amount`, dompet tujuan menerima sisanya setelah potongan.
 * Hanya potongannya yang dicatat sebagai pengeluaran, karena uang pokoknya masih milik pengguna.
 */
export async function saveTransfer(t: { from: string; to: string; amount: number; fee?: number | null; date: string; note?: string | null }): Promise<Undo> {
  const fee = t.fee ?? 0;
  if (t.from === t.to) throw new Error(tr('Dompet asal dan tujuan harus beda.'));
  if (fee < 0 || fee >= t.amount) throw new Error(tr('Potongan harus lebih kecil dari nominalnya.'));
  const id = newId();
  const feeId = `${id}-fee`;
  await saveRow('transfers', { id, from_wallet_id: t.from, to_wallet_id: t.to, amount: t.amount - fee, date: t.date });
  if (fee > 0) await saveRow('transactions', { id: feeId, type: 'expense', amount: fee, category: FEE_CATEGORY, note: t.note ? tr('Potongan {0}', t.note) : null, date: t.date, wallet_id: t.from });
  return async () => {
    await removeRow('transfers', id);
    if (fee > 0) await deleteTransaction(feeId);
  };
}

/** Mencatat satu kejadian jadwal lalu memajukan jadwalnya. */
export async function recordRecurring(r: Recurring, wallets: Wallet[], date = localDate()): Promise<Undo> {
  let undo: Undo;
  if (r.type === 'transfer') {
    const exists = (id?: string | null) => wallets.some((w) => w.id === id);
    if (!exists(r.wallet_id) || !exists(r.to_wallet_id)) throw new Error(tr('Dompet asal atau tujuannya sudah dihapus. Ubah dulu jadwalnya.'));
    undo = await saveTransfer({ from: r.wallet_id!, to: r.to_wallet_id!, amount: r.amount, fee: r.fee, date, note: r.note });
  } else {
    const id = newId();
    await saveRow('transactions', { id, type: r.type, amount: r.amount, category: r.category, note: r.note, date, wallet_id: r.wallet_id });
    undo = () => deleteTransaction(id);
  }
  await saveRow('recurring', { ...r, next_date: nextDate(r) } as unknown as Record<string, string | number | null>);
  return async () => {
    await undo();
    await saveRow('recurring', { ...r } as unknown as Record<string, string | number | null>);
  };
}

/** Jadwal bertanda otomatis yang sudah jatuh tempo, termasuk yang terlewat selama aplikasi tidak dibuka. */
export async function recordDue(recurring: Recurring[], wallets: Wallet[], today = localDate()): Promise<Undo[]> {
  const undos: Undo[] = [];
  for (const start of recurring) {
    let r = start;
    for (let i = 0; r.auto && r.next_date <= today && i < 60; i++) {
      try {
        undos.push(await recordRecurring(r, wallets, r.next_date));
      } catch (error) {
        console.error(error);
        break; // tetap tampil sebagai jatuh tempo supaya bisa diperbaiki pengguna
      }
      r = { ...r, next_date: nextDate(r) };
    }
  }
  return undos;
}

/** "Rp 100.000 keluar dari BCA, Rp 99.850 sampai di Saham." */
export const transferHint = (amount: number, fee: number, from: string, to: string) =>
  tr('{0} keluar dari {1}, {2} sampai di {3}.', rupiah(amount), from, rupiah(Math.max(0, amount - fee)), to);
