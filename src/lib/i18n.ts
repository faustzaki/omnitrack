import { useSettingsStore } from '../stores/settingsStore';
import { EN, EN_DATA } from './en';

export type Language = 'id' | 'en';

export const english = () => useSettingsStore.getState().language === 'en';

/** Nama bawaan seperti kategori. Datanya tetap Indonesia; nama buatan pengguna tidak diubah. */
export const trName = (name: string) => (english() && Object.hasOwn(EN_DATA, name) ? EN_DATA[name]! : name);

/** Teks antarmuka sesuai bahasa pilihan. Contoh: tr('Sisa {0}', rupiah(n)). */
export function tr(text: string, ...args: unknown[]): string {
  const base = english() && Object.hasOwn(EN, text) ? EN[text]! : text;
  return args.length ? base.replace(/\{(\d)\}/g, (_, i) => trName(String(args[Number(i)]))) : base;
}

/** Untuk komponen yang tidak memakai useTheme, supaya ikut tergambar ulang saat bahasa diganti. */
export const useLanguage = () => useSettingsStore((s) => s.language);
