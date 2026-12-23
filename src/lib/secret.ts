import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Rahasia milik pengguna (API key, kunci database): terenkripsi di HP, localStorage di web.

export async function readSecret(name: string): Promise<string> {
  try {
    return (Platform.OS === 'web' ? localStorage.getItem(name) : await SecureStore.getItemAsync(name)) ?? '';
  } catch {
    return '';
  }
}

/** Nilai kosong berarti dihapus. */
export async function writeSecret(name: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (value) localStorage.setItem(name, value);
    else localStorage.removeItem(name);
  } else if (value) await SecureStore.setItemAsync(name, value);
  else await SecureStore.deleteItemAsync(name);
}
