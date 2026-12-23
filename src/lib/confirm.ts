import { create } from 'zustand';
import { tr } from './i18n';

type Ask = { title: string; message: string; yes: string; danger: boolean; onYes: () => void };

export const useConfirm = create<{ current: Ask | null }>(() => ({ current: null }));

/** Pop up "yakin?" sebelum tindakan yang tidak bisa dibatalkan. */
export function confirm(title: string, message: string, onYes: () => void, { yes = tr('Hapus'), danger = true } = {}) {
  useConfirm.setState({ current: { title, message, yes, danger, onYes } });
}
