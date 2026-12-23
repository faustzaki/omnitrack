import * as SecureStore from 'expo-secure-store';
import { generateAdvice } from './aiService';
import { localDate } from '../lib/format';
import type { Language } from '../lib/i18n';

const KEY = 'daily-advice';
const inFlight: Partial<Record<Language, Promise<string[]>>> = {};

async function read(): Promise<{ date: string; language?: Language; list: string[] } | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Saran AI hari ini; dibuat sekali sehari supaya hemat kuota. */
export async function loadAdvice(online: boolean, language: Language): Promise<string[]> {
  const cached = await read();
  if (cached?.date === localDate() && (cached.language ?? 'id') === language) return cached.list;
  if (!online) return [];
  inFlight[language] ??= generateAdvice()
    .then(async (list) => {
      await SecureStore.setItemAsync(KEY, JSON.stringify({ date: localDate(), language, list })).catch(() => {});
      return list;
    })
    .catch(() => [])
    .finally(() => {
      delete inFlight[language];
    });
  return inFlight[language]!;
}
