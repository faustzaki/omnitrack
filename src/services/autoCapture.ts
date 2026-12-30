// Draf transaksi dari notifikasi bank. Disimpan setelah disetujui, atau langsung kalau pengguna menyalakan simpan otomatis.
import { create } from 'zustand';
import { BANK_APPS, PAIR_WINDOW, toDrafts, notifyRules, parseBankNotif, type BankApp, type BankDraft, type Captured } from '../lib/bankNotif';
import { DEFAULT_WALLET_ID } from '../lib/finance';
import { localDate, newId } from '../lib/format';
import { useSettingsStore } from '../stores/settingsStore';
import type { Wallet } from '../types';
import { tr } from '../lib/i18n';
import { deleteTransaction, saveRow } from './localDb';
import { saveTransfer, type Undo } from './recurring';
import { native } from './native';

export const captureSupported = !!native;

export const useCapture = create<{ drafts: BankDraft[]; allowed: boolean }>(() => ({ drafts: [], allowed: false }));

/** Dipanggil saat aplikasi dibuka atau kembali ke depan. */
export function refreshCapture(): void {
  if (!native) return;
  const on = useSettingsStore.getState().autoCapture;
  // Daftar aplikasi dikirim ulang tiap kali supaya ikut pembaruan aplikasi.
  native.setWatchedApps(on ? Object.keys(BANK_APPS) : []);
  native.setNotifyRules(JSON.stringify(notifyRules(tr('Transaksi terdeteksi'), tr('Transaksi {0} terdeteksi', '{app}'), tr('{0} · ketuk untuk mencatatnya di OmniTrack.', 'Rp {amount}'))));
  const captured = JSON.parse(native.readCaptured()) as Captured[];
  const drafts = toDrafts(captured);
  // Yang ternyata bukan transaksi (promo, tagihan) langsung dibuang.
  const keep = new Set(drafts.flatMap((d) => d.ids));
  const drop = captured.filter((n) => !keep.has(n.id) && Date.now() - n.time > PAIR_WINDOW).map((n) => n.id);
  if (drop.length) native.removeCaptured(drop);
  const allowed = native.hasNotificationAccess();
  if (on && allowed) native.reconnectListener();
  useCapture.setState({ drafts, allowed });
}

export type Seen = { app: string; title: string; text: string; time: number; read: boolean };

/** Notifikasi terakhir dari bank dan e-wallet, terbaru dulu, beserta apakah terbaca sebagai transaksi. */
export function recentNotifs(): Seen[] {
  if (!native) return [];
  const list = JSON.parse(native.readRecent()) as Omit<Captured, 'id'>[];
  return list.reverse().map((n) => ({ app: BANK_APPS[n.pkg]?.app ?? n.pkg, title: n.title, text: n.text, time: n.time, read: !!parseBankNotif({ ...n, id: '' }) }));
}

export function dismissDrafts(drafts: BankDraft[]): void {
  const ids = drafts.flatMap((d) => d.ids);
  native?.removeCaptured(ids);
  useCapture.setState((s) => ({ drafts: s.drafts.filter((d) => !ids.includes(d.id)) }));
}

/** Bank dan e-wallet yang terpasang di HP ini, satu baris per dompet. */
export function installedBanks(): { wallet: string; apps: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const pkg of native?.installedApps(Object.keys(BANK_APPS)) ?? []) {
    const { app, wallet } = BANK_APPS[pkg]!;
    groups.set(wallet, [...(groups.get(wallet) ?? []), app]);
  }
  return [...groups].map(([wallet, apps]) => ({ wallet, apps }));
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Dompet yang namanya cocok dengan aplikasinya, misalnya "GoPay" atau "Tabungan BCA". */
export function findWallet(bank: BankApp, wallets: Wallet[]): Wallet | undefined {
  const names = [plain(bank.wallet), plain(bank.app)];
  // "Dana darurat" bukan e-wallet DANA, jadi DANA harus persis.
  const word = bank.wallet === 'DANA' ? null : new RegExp(`\\b${bank.wallet}\\b`, 'i');
  return wallets.find((w) => names.includes(plain(w.name))) ?? wallets.find((w) => word?.test(w.name));
}

export const walletFor = (bank: BankApp, wallets: Wallet[]): string => findWallet(bank, wallets)?.id ?? DEFAULT_WALLET_ID;

/** Pindah dana yang salah satu dompetnya belum dibuat belum bisa disimpan. */
export const canSave = (d: BankDraft, wallets: Wallet[]) => d.type !== 'transfer' || walletFor(d, wallets) !== walletFor(d.to!, wallets);

/** Mengembalikan pembatalnya, satu per draf, untuk tombol Urungkan. */
export async function saveDrafts(drafts: BankDraft[], wallets: Wallet[]): Promise<Undo[]> {
  const undos: Undo[] = [];
  for (const d of drafts) {
    const date = localDate(new Date(d.time));
    if (d.type === 'transfer') {
      undos.push(await saveTransfer({ from: walletFor(d, wallets), to: walletFor(d.to!, wallets), amount: d.amount, date }));
    } else {
      const id = newId();
      await saveRow('transactions', { id, type: d.type, amount: d.amount, category: d.category, note: d.note, date, wallet_id: walletFor(d, wallets) });
      undos.push(() => deleteTransaction(id));
    }
    dismissDrafts([d]);
  }
  return undos;
}

/** Jeda sebelum disimpan sendiri, menunggu kabar dari akun tujuan kalau ternyata pindah dana. */
export const SETTLE = 60_000;

/** Draf yang boleh disimpan tanpa ditanya: semua dompetnya sudah dikenali. */
export const autoSavable = (drafts: BankDraft[], wallets: Wallet[]) =>
  useSettingsStore.getState().autoSave ? drafts.filter((d) => Date.now() - d.time >= SETTLE && findWallet(d, wallets) && (!d.to || findWallet(d.to, wallets)) && canSave(d, wallets)) : [];
