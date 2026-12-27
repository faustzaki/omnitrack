import { create } from 'zustand';

/** `at`: waktu muncul, supaya toast yang berpindah ke pop up melanjutkan hitungannya. */
export type ToastData = { id: number; at: number; kind: 'success' | 'error' | 'info'; message: string; undo?: () => Promise<unknown> | unknown; flash?: 'saved' | 'deleted' };

/** `sheets`: jumlah pop up terbuka. `version`: naik saat data berubah lewat Urungkan. */
export const useToast = create<{ current: ToastData | null; sheets: number; version: number }>(() => ({ current: null, sheets: 0, version: 0 }));

let seq = 0;
const show = (kind: ToastData['kind'], message: string, undo?: ToastData['undo'], flash?: ToastData['flash']) => useToast.setState({ current: { id: ++seq, at: Date.now(), kind, message, undo, flash } });

export const toast = {
  success: (message: string) => show('success', message),
  error: (message: string) => show('error', message),
  info: (message: string) => show('info', message),
  /** Berhasil disimpan, dengan tombol Urungkan. */
  saved: (message: string, undo: NonNullable<ToastData['undo']>) => show('success', message, undo, 'saved'),
  /** Berhasil dihapus. `undo` mengembalikan datanya. */
  deleted: (message: string, undo?: ToastData['undo']) => show('success', message, undo, 'deleted'),
};

export const closeToast = () => useToast.setState({ current: null });
export const dataChanged = () => useToast.setState((s) => ({ version: s.version + 1 }));
