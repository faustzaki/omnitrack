import { Linking, Platform } from 'react-native';
import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import { confirm, useConfirm } from '../lib/confirm';
import { tr } from '../lib/i18n';
import { localDate } from '../lib/format';
import { toast } from '../lib/toast';
import { useSettingsStore } from '../stores/settingsStore';

// Dua jalur: APK baru di GitHub Releases (perlu dipasang), dan perubahan kecil lewat
// EAS Update yang langsung terpasang tanpa mengunduh APK.

const REPO = 'faustzaki/omnitrack';

export const appVersion = Application.nativeApplicationVersion ?? '';

/** true kalau versi `a` lebih baru dari `b`. Contoh: '1.10.0' lebih baru dari '1.9.2'. */
export function isNewer(a: string, b: string): boolean {
  const parts = (v: string) => v.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

export type Update = { kind: 'apk'; version: string; url: string } | { kind: 'ota' } | { kind: 'none' };

async function findRelease(): Promise<Update> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 15000);
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, signal: abort.signal });
    if (res.status === 404) return { kind: 'none' }; // belum ada rilis
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const release = await res.json();
    const version = String(release.tag_name ?? '');
    const apk = (release.assets ?? []).find((a: { name?: string }) => a.name?.endsWith('.apk'))?.browser_download_url;
    if (!isNewer(version, appVersion) || !String(apk).startsWith(`https://github.com/${REPO}/`)) return { kind: 'none' };
    return { kind: 'apk', version: version.replace(/^v/, ''), url: apk };
  } finally {
    clearTimeout(timer);
  }
}

/** APK didahulukan karena perubahan kecil dibuat untuk versi yang sudah terpasang. */
export async function findUpdate(): Promise<Update> {
  const release = await findRelease();
  if (release.kind !== 'none' || __DEV__ || !Updates.isEnabled) return release;
  try {
    return (await Updates.checkForUpdateAsync()).isAvailable ? { kind: 'ota' } : release;
  } catch {
    return release;
  }
}

async function install(update: Update) {
  try {
    if (update.kind === 'apk') return await Linking.openURL(update.url);
    toast.info(tr('Mengunduh pembaruan…'));
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
  } catch {
    toast.error(tr('Pembaruan gagal diunduh. Coba lagi.'));
  }
}

function offer(update: Update) {
  if (update.kind === 'apk')
    confirm(tr('Versi {0} tersedia', update.version), tr('APK akan diunduh lewat browser. Buka file itu untuk memasangnya; datamu tetap ada.'), () => install(update), { yes: tr('Unduh'), danger: false });
  else if (update.kind === 'ota') confirm(tr('Pembaruan tersedia'), tr('Aplikasi akan dimuat ulang sebentar. Datamu tetap ada.'), () => install(update), { yes: tr('Perbarui'), danger: false });
}

// GitHub membatasi permintaan tanpa login, jadi pengecekan otomatis diberi jeda.
const RECHECK_MS = 15 * 60 * 1000;
let lastCheck = 0;

/**
 * Saat aplikasi dibuka atau kembali ke depan: APK baru ditawarkan sekali sehari sampai dipasang.
 * Diam kalau gagal.
 */
export async function checkOnLaunch() {
  if (Platform.OS !== 'android' || __DEV__ || Date.now() - lastCheck < RECHECK_MS) return;
  lastCheck = Date.now();
  try {
    const update = await findUpdate();
    const { offeredUpdate, setOfferedUpdate } = useSettingsStore.getState();
    const today = update.kind === 'apk' ? `${update.version} ${localDate()}` : '';
    if (today && offeredUpdate === today) return;
    // Jangan menimpa pertanyaan lain yang sedang terbuka.
    if (useConfirm.getState().current) lastCheck = 0;
    else {
      if (today) setOfferedUpdate(today);
      offer(update);
    }
  } catch {
    // Offline atau GitHub sedang membatasi permintaan; dicoba lagi nanti.
    lastCheck = 0;
  }
}

export async function checkNow() {
  try {
    const update = await findUpdate();
    if (update.kind === 'none') toast.success(tr('Kamu sudah memakai versi terbaru.'));
    else offer(update);
  } catch {
    toast.error(tr('Tidak bisa mengecek pembaruan. Periksa koneksi internet.'));
  }
}
