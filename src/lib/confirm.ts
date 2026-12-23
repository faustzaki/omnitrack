import { create } from 'zustand';

type Ask = { title: string; message: string; yes: string; onYes: () => void };

export const useConfirm = create<{ current: Ask | null }>(() => ({ current: null }));

/** Pop up "yakin?" sebelum tindakan yang tidak bisa dibatalkan. */
export function confirm(title: string, message: string, onYes: () => void, yes = 'Hapus') {
  useConfirm.setState({ current: { title, message, yes, onYes } });
}
