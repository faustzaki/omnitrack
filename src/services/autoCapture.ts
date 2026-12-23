// Draf transaksi dari notifikasi bank. Tidak ada yang tersimpan sebelum disetujui pengguna.
import { create } from 'zustand';
import { BANK_APPS, toDrafts, type BankDraft, type Captured } from '../lib/bankNotif';
import { DEFAULT_WALLET_ID } from '../lib/finance';
import { localDate, newId } from '../lib/format';
import { useSettingsStore } from '../stores/settingsStore';
import type { Wallet } from '../types';
import { insertTransaction } from './localDb';
import { native } from './native';

export const captureSupported = !!native;

export const useCapture = create<{ drafts: BankDraft[]; allowed: boolean }>(() => ({ drafts: [], allowed: false }));

/** Dipanggil saat aplikasi dibuka atau kembali ke depan. */
export function refreshCapture(): void {
  if (!native) return;
  const on = useSettingsStore.getState().autoCapture;
  // Daftar aplikasi dikirim ulang tiap kali supaya ikut pembaruan aplikasi.
  native.setWatchedApps(on ? Object.keys(BANK_APPS) : []);
  const captured = JSON.parse(native.readCaptured()) as Captured[];
  const drafts = toDrafts(captured);
  // Yang ternyata bukan transaksi (promo, tagihan) langsung dibuang.
  const keep = new Set(drafts.flatMap((d) => d.ids));
  const drop = captured.filter((n) => !keep.has(n.id)).map((n) => n.id);
  if (drop.length) native.removeCaptured(drop);
  useCapture.setState({ drafts, allowed: native.hasNotificationAccess() });
}

export function dismissDrafts(drafts: BankDraft[]): void {
  const ids = drafts.flatMap((d) => d.ids);
  native?.removeCaptured(ids);
  useCapture.setState((s) => ({ drafts: s.drafts.filter((d) => !ids.includes(d.id)) }));
}

/** Dompet yang namanya cocok dengan aplikasinya, misalnya "GoPay" atau "BCA". */
export function walletFor(draft: BankDraft, wallets: Wallet[]): string {
  const app = draft.app.toLowerCase();
  const hit = wallets.find((w) => {
    const name = w.name.toLowerCase().trim();
    return name.length >= 3 && (app.includes(name) || name.includes(app));
  });
  return hit?.id ?? DEFAULT_WALLET_ID;
}

/** Mengembalikan id transaksi yang dibuat, untuk tombol Urungkan. */
export async function saveDrafts(drafts: BankDraft[], wallets: Wallet[]): Promise<string[]> {
  const saved: string[] = [];
  for (const d of drafts) {
    const id = newId();
    await insertTransaction({ id, user_id: 'default-user', type: d.type, amount: d.amount, category: d.category, note: d.note, date: localDate(new Date(d.time)), wallet_id: walletFor(d, wallets) });
    dismissDrafts([d]);
    saved.push(id);
  }
  return saved;
}
