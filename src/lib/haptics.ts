import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { useSettingsStore } from '../stores/settingsStore';

/** Jeda antarbagian jawaban AI yang muncul; getarannya memakai irama yang sama. */
export const REPLY_STEP_MS = 90;
const MAX_TICKS = 6;

const allowed = () => Platform.OS !== 'web' && useSettingsStore.getState().hapticEnabled;

/** Satu getaran saat jawaban AI datang, lalu ketukan halus mengikuti bagian yang muncul. */
export function buzzReply(blocks: number) {
  if (!allowed()) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
  for (let i = 1; i < Math.min(blocks, MAX_TICKS); i++) {
    setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}), i * REPLY_STEP_MS);
  }
}

export function buzzError() {
  if (allowed()) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}
