import { useSettingsStore } from '../stores/settingsStore';
import { rupiah } from './format';

const HIDDEN = 'Rp ••••••';

/** Tombol mata di kartu saldo: hanya saldo total yang disamarkan, angka lain tetap terlihat. */
export function usePrivacy() {
  const hidden = useSettingsStore((s) => s.hideBalance);
  return {
    hidden,
    total: (n: number) => (hidden ? HIDDEN : rupiah(n)),
    /** Untuk kalimat (misalnya saran AI) yang mungkin menyebut saldo total. */
    mask: (text: string, balance: number) => {
      const digits = String(Math.abs(balance));
      return hidden ? text.replace(/-?Rp\s?-?[\d.]*\d/g, (m) => (m.replace(/\D/g, '') === digits ? HIDDEN : m)) : text;
    },
  };
}
