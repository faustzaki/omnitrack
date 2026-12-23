import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { HttpError, retryWithBackoff } from './networkUtils';

// Satu pintu ke Gemini: penyimpanan API key, pemanggilan, dan pesan galatnya.

const MODEL = 'gemini-3.8-flash';
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const ENV_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';
const STORE_KEY = 'gemini-api-key';

/** `key`: API key yang diisi pengguna di Pengaturan; kosong berarti memakai key bawaan. */
export const useApiKey = create<{ key: string }>(() => ({ key: '' }));

let loading: Promise<void> | null = null;

/** Membaca key tersimpan, cukup sekali. Di HP disimpan terenkripsi, di web memakai localStorage. */
export function loadApiKey(): Promise<void> {
  loading ??= (async () => {
    try {
      const saved = Platform.OS === 'web' ? localStorage.getItem(STORE_KEY) : await SecureStore.getItemAsync(STORE_KEY);
      if (saved) useApiKey.setState({ key: saved });
    } catch {
      // Belum ada key tersimpan.
    }
  })();
  return loading;
}

export async function saveApiKey(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (key) localStorage.setItem(STORE_KEY, key);
    else localStorage.removeItem(STORE_KEY);
  } else if (key) await SecureStore.setItemAsync(STORE_KEY, key);
  else await SecureStore.deleteItemAsync(STORE_KEY);
  useApiKey.setState({ key });
}

export const hasBuiltInKey = !!ENV_KEY;

function explain(status: number, body: string): string {
  if (/API_KEY_INVALID|API key not valid/i.test(body) || status === 401) return 'API key tidak valid. Periksa lagi di Pengaturan, bagian Asisten AI.';
  if (status === 402) return 'Saldo Gemini untuk key ini habis. Isi saldo di AI Studio atau pakai key lain di Pengaturan.';
  if (status === 403) return 'API key ini tidak punya izin memakai Gemini.';
  if (status === 404) return `Model ${MODEL} tidak tersedia untuk key ini.`;
  if (status === 429) return 'Kuota key ini sedang habis. Tunggu sebentar atau pakai key lain.';
  if (status === 400) return 'Permintaan ditolak Gemini. Coba tulis ulang pesannya.';
  return `Gemini sedang bermasalah (${status}). Coba lagi.`;
}

export type GeminiPart = {
  text?: string;
  thought?: boolean;
  inline_data?: { mime_type: string; data: string };
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
};
export type GeminiContent = { role: 'user' | 'model'; parts: GeminiPart[] };

async function request(key: string, body: object, signal?: AbortSignal): Promise<GeminiContent> {
  const res = await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal });
  if (!res.ok) throw new HttpError(explain(res.status, await res.text().catch(() => '')), res.status);
  const data = await res.json();
  const content = data.candidates?.[0]?.content;
  if (!content?.parts?.length) throw new Error('Gemini tidak memberi jawaban. Coba tulis ulang pesannya.');
  return content;
}

/** Mengembalikan isi jawaban apa adanya; `thoughtSignature` di dalamnya wajib dikirim balik utuh. */
export async function callGemini(body: object): Promise<GeminiContent> {
  await loadApiKey();
  const key = useApiKey.getState().key || ENV_KEY;
  if (!key) throw new Error('Belum ada API key. Isi di Pengaturan, bagian Asisten AI.');
  return retryWithBackoff(() => request(key, body), { maxRetries: 2, initialDelayMs: 2000, retryOnStatus: [503] });
}

export const answerText = (content: GeminiContent) =>
  content.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();

export type KeyCheck = { status: 'ok' | 'limited' | 'bad' | 'offline'; message: string };

/** Mengirim satu pesan pendek, jadi yang diuji benar-benar kemampuan menjawab chat. Kosong: cek key yang aktif. */
export async function checkApiKey(typed: string): Promise<KeyCheck> {
  await loadApiKey();
  const key = typed || useApiKey.getState().key || ENV_KEY;
  if (!key) return { status: 'bad', message: 'Belum ada API key untuk dicek.' };
  if (!/^[\x21-\x7e]{20,}$/.test(key)) return { status: 'bad', message: 'Bentuk API key tidak benar. Salin ulang dari AI Studio.' };
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 20000);
  try {
    await request(key, { contents: [{ role: 'user', parts: [{ text: 'Balas satu kata: siap' }] }] }, abort.signal);
    return { status: 'ok', message: `Key aktif dan bisa dipakai chat (${MODEL}).` };
  } catch (error) {
    if (error instanceof HttpError) {
      // Key dikenali, hanya saldo, kuota, atau layanannya yang bermasalah.
      const limited = error.status === 402 || error.status === 429 || error.status >= 500;
      return { status: limited ? 'limited' : 'bad', message: error.message };
    }
    return { status: 'offline', message: 'Tidak bisa menghubungi Gemini. Periksa koneksi internet.' };
  } finally {
    clearTimeout(timer);
  }
}
