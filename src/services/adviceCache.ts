import * as SecureStore from 'expo-secure-store';
import { generateAdvice } from './aiService';
import { localDate } from '../lib/format';

const KEY = 'daily-advice';
let inFlight: Promise<string[]> | null = null;

async function read(): Promise<{ date: string; list: string[] } | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Saran AI hari ini; dibuat sekali sehari supaya hemat kuota. */
export async function loadAdvice(online: boolean): Promise<string[]> {
  const cached = await read();
  if (cached?.date === localDate()) return cached.list;
  if (!online) return [];
  inFlight ??= generateAdvice()
    .then(async (list) => {
      await SecureStore.setItemAsync(KEY, JSON.stringify({ date: localDate(), list })).catch(() => {});
      return list;
    })
    .catch(() => [])
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
