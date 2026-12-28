// Pencatatan tanpa input: notifikasi bank dan jadwal rutin yang ditandai otomatis.
import { dataChanged, toast } from '../lib/toast';
import { tr } from '../lib/i18n';
import { useSettingsStore } from '../stores/settingsStore';
import { autoSavable, refreshCapture, saveDrafts, SETTLE, useCapture } from './autoCapture';
import { loadFinance } from './financeData';
import { syncRecurringReminders } from './notificationService';
import { recordDue } from './recurring';
import { flushToSupabase } from './syncQueue';

let running: Promise<void> | null = null;
let later: ReturnType<typeof setTimeout> | undefined;

/** Dipanggil saat aplikasi dibuka atau kembali ke depan. Panggilan yang bertumpuk digabung. */
export function autoRecord(): Promise<void> {
  running ??= run().catch(console.error).finally(() => { running = null; });
  return running;
}

async function run() {
  refreshCapture();
  const { recurring, wallets } = await loadFinance();
  const undos = [...(await recordDue(recurring, wallets)), ...(await saveDrafts(autoSavable(useCapture.getState().drafts, wallets), wallets))];
  clearTimeout(later);
  // Yang baru saja masuk diperiksa lagi sebentar kemudian.
  if (useSettingsStore.getState().autoSave && useCapture.getState().drafts.some((d) => Date.now() - d.time < SETTLE)) later = setTimeout(autoRecord, SETTLE);
  if (undos.length === 0) return;
  const remind = async () => syncRecurringReminders((await loadFinance()).recurring);
  toast.saved(tr('{0} transaksi dicatat otomatis.', undos.length), async () => {
    // Dari yang terakhir, supaya jadwal yang maju beberapa kali kembali ke posisi awal.
    for (const undo of [...undos].reverse()) await undo();
    await remind();
  });
  dataChanged();
  await remind();
  flushToSupabase();
}
