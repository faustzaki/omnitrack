import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { tr } from '../lib/i18n';

export const lockSupported = Platform.OS !== 'web';

/** Benar kalau HP punya sidik jari, wajah, PIN, atau pola. */
export async function canLock(): Promise<boolean> {
  return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;
}

export async function unlock(): Promise<boolean> {
  // Kunci layar HP sudah dihapus: menolak masuk hanya akan mengunci pemiliknya selamanya.
  if (!(await canLock())) return true;
  return (await LocalAuthentication.authenticateAsync({ promptMessage: tr('Buka OmniTrack'), cancelLabel: tr('Batal') })).success;
}
