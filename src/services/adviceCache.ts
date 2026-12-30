import * as SecureStore from 'expo-secure-store';
import { generateAdvice } from './aiService';
import type { Insight } from '../lib/finance';

const KEY = 'daily-insight-v2';
const inFlight: Record<string, Promise<Insight[]>> = {};

async function read(): Promise<{ signature: string; list: Insight[] } | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Insight dari AI. `signature` berisi tanggal, bahasa, dan pola tidak biasa yang terdeteksi,
 * jadi dibuat ulang hanya saat ada yang baru. Selain itu dipakai yang tersimpan supaya hemat kuota.
 */
export async function loadAdvice(online: boolean, signature: string): Promise<Insight[]> {
  const cached = await read();
  if (cached?.signature === signature) return cached.list;
  if (!online) return [];
  inFlight[signature] ??= generateAdvice()
    .then(async (list) => {
      await SecureStore.setItemAsync(KEY, JSON.stringify({ signature, list })).catch(() => {});
      return list;
    })
    .catch(() => [])
    .finally(() => {
      delete inFlight[signature];
    });
  return inFlight[signature]!;
}
