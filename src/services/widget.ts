import { safeToSpend } from '../lib/finance';
import { localDate, rupiah } from '../lib/format';
import { tr } from '../lib/i18n';
import { useSettingsStore } from '../stores/settingsStore';
import type { Finance } from './financeData';
import { native } from './native';

const DAYS = 14;

/** Widget tidak bisa menghitung sendiri, jadi angkanya disiapkan untuk dua minggu ke depan. */
export function syncWidget(data: Finance): void {
  if (!native) return;
  const { hideBalance } = useSettingsStore.getState();
  const now = new Date();
  const days: Record<string, string> = {};
  for (let i = 0; i < DAYS; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    days[localDate(day)] = hideBalance ? 'Rp ••••••' : rupiah(safeToSpend({ ...data, now: day }).left);
  }
  native.setWidget(JSON.stringify({ label: tr('Aman dibelanjakan hari ini'), stale: tr('Buka aplikasi'), days }));
}
