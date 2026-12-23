// src/lib/toast.ts
// Dependency-free toast. Previously wrapped sonner-native, which drags in
// react-native-reanimated just to fade a rectangle. One module-level listener,
// one setTimeout per message, zero animation frames.
export type ToastKind = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: number;
  kind: ToastKind;
  text: string;
}

type Listener = (msg: ToastMessage | null) => void;

let listener: Listener | null = null;
let counter = 0;
let hideTimer: ReturnType<typeof setTimeout> | null = null;

export function subscribeToast(fn: Listener) {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}

function show(kind: ToastKind, text: string, duration = 2600) {
  counter += 1;
  listener?.({ id: counter, kind, text });
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => listener?.(null), duration);
}

export const toast = {
  success: (msg: string) => show('success', msg),
  error: (msg: string) => show('error', msg),
  info: (msg: string) => show('info', msg),
};
