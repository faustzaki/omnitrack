import { useSettingsStore } from '../stores/settingsStore';
import { rupiah } from './format';

const HIDDEN = 'Rp ••••••';

/** Menyamarkan nominal saat pengguna menyembunyikan saldo. */
export function usePrivacy() {
  const hidden = useSettingsStore((s) => s.hideBalance);
  return {
    hidden,
    money: (n: number) => (hidden ? HIDDEN : rupiah(n)),
    /** Untuk kalimat yang memuat nominal. */
    mask: (text: string) => (hidden ? text.replace(/-?Rp\s?-?[\d.]*\d/g, HIDDEN) : text),
  };
}
