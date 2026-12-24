import { create } from 'zustand';
import { HttpError } from './networkUtils';
import { tr } from '../lib/i18n';
import { readSecret, writeSecret } from '../lib/secret';

// Satu pintu ke Gemini: penyimpanan API key, pemanggilan, dan pesan galatnya.

/** Urutan pilihan. Model utama sering penuh di paket gratis dan kuotanya kecil, jadi ada cadangan; kuota tiap model terpisah. */
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] as const;
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 30000;
/** Setelah pindah ke cadangan, model utama baru dicoba lagi sesudah jeda ini. */
const FALLBACK_MS = 10 * 60 * 1000;
const ENV_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';
const STORE_KEY = 'gemini-api-key';

/** `key`: API key yang diisi pengguna di Pengaturan; kosong berarti memakai key bawaan. */
export const useApiKey = create<{ key: string }>(() => ({ key: '' }));

let loading: Promise<void> | null = null;

/** Membaca key tersimpan, cukup sekali. Di HP disimpan terenkripsi, di web memakai localStorage. */
export function loadApiKey(): Promise<void> {
  loading ??= (async () => {
    const saved = await readSecret(STORE_KEY);
    if (saved) useApiKey.setState({ key: saved });
  })();
  return loading;
}

export async function saveApiKey(key: string): Promise<void> {
  await writeSecret(STORE_KEY, key);
  useApiKey.setState({ key });
}

export const hasBuiltInKey = !!ENV_KEY;

function explain(status: number, body: string, model: string): string {
  if (/API_KEY_INVALID|API key not valid/i.test(body) || status === 401) return tr('API key tidak valid. Periksa lagi di Pengaturan, bagian Asisten AI.');
  if (status === 402) return tr('Saldo Gemini untuk key ini habis. Isi saldo di AI Studio atau pakai key lain di Pengaturan.');
  if (status === 403) return tr('API key ini tidak punya izin memakai Gemini.');
  if (status === 404) return tr('Model {0} tidak tersedia untuk key ini.', model);
  if (status === 429) return tr('Kuota key ini sedang habis. Tunggu sebentar atau pakai key lain.');
  if (status === 503) return tr('Server Gemini sedang penuh. Coba lagi beberapa menit lagi.');
  if (status === 400) return tr('Permintaan ditolak Gemini. Coba tulis ulang pesannya.');
  return tr('Gemini sedang bermasalah ({0}). Coba lagi.', status);
}

export type GeminiPart = {
  text?: string;
  thought?: boolean;
  inline_data?: { mime_type: string; data: string };
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
};
export type GeminiContent = { role: 'user' | 'model'; parts: GeminiPart[] };

/** Gemini terhubung tetapi tidak selesai menjawab; berbeda dari tidak ada internet. */
class SlowError extends Error {}

async function request(key: string, model: string, body?: object, timeoutMs = TIMEOUT_MS): Promise<any> {
  const abort = new AbortController();
  let expired = false;
  const timer = setTimeout(() => { expired = true; abort.abort(); }, timeoutMs);
  try {
    const res = await fetch(body ? `${BASE}/${model}:generateContent` : `${BASE}/${model}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-goog-api-key': key, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal: abort.signal,
    });
    if (!res.ok) throw new HttpError(explain(res.status, await res.text().catch(() => ''), model), res.status);
    return await res.json();
  } catch (error) {
    if (expired) throw new SlowError(tr('Gemini terlalu lama menjawab. Coba lagi sebentar lagi.'));
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

let preferred = 0;
let preferredUntil = 0;

/** Mencoba model satu per satu; pindah hanya kalau masalahnya ada di model itu, bukan di key atau koneksi. */
async function generate(key: string, body: object): Promise<{ content: GeminiContent; model: string }> {
  const start = Date.now() < preferredUntil ? preferred : 0;
  let failure: unknown;
  for (let i = 0; i < MODELS.length; i++) {
    const index = (start + i) % MODELS.length;
    const model = MODELS[index]!;
    try {
      const content = (await request(key, model, body)).candidates?.[0]?.content;
      if (!content?.parts?.length) throw new Error(tr('Gemini tidak memberi jawaban. Coba tulis ulang pesannya.'));
      if (index !== start) {
        preferred = index;
        preferredUntil = Date.now() + FALLBACK_MS;
      }
      return { content, model };
    } catch (error) {
      const busy = error instanceof SlowError || (error instanceof HttpError && (error.status === 404 || error.status === 429 || error.status >= 500));
      if (!busy) throw error;
      failure ??= error;
    }
  }
  throw failure;
}

/** Mengembalikan isi jawaban apa adanya; `thoughtSignature` di dalamnya wajib dikirim balik utuh. */
export async function callGemini(body: object): Promise<GeminiContent> {
  await loadApiKey();
  const key = useApiKey.getState().key || ENV_KEY;
  if (!key) throw new Error(tr('Belum ada API key. Isi di Pengaturan, bagian Asisten AI.'));
  return (await generate(key, body)).content;
}

export const answerText = (content: GeminiContent) =>
  content.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();

export type KeyCheck = { status: 'ok' | 'limited' | 'bad' | 'offline'; message: string };

/** Mengirim satu pesan pendek, jadi yang diuji benar-benar kemampuan menjawab chat. Kosong: cek key yang aktif. */
export async function checkApiKey(typed: string): Promise<KeyCheck> {
  await loadApiKey();
  const key = typed || useApiKey.getState().key || ENV_KEY;
  if (!key) return { status: 'bad', message: tr('Belum ada API key untuk dicek.') };
  if (!/^[\x21-\x7e]{20,}$/.test(key)) return { status: 'bad', message: tr('Bentuk API key tidak benar. Salin ulang dari AI Studio.') };
  try {
    // Mengenali key dulu tanpa meminta jawaban, supaya server yang lambat tidak dikira key atau internet yang salah.
    await request(key, MODELS[0], undefined, 15000);
  } catch (error) {
    if (error instanceof HttpError) {
      if (error.status !== 404 && error.status !== 429 && error.status < 500) return { status: error.status === 402 ? 'limited' : 'bad', message: error.message };
    } else {
      const reason = error instanceof Error ? error.message : String(error);
      return { status: 'offline', message: tr('Tidak bisa menghubungi Gemini. Periksa internet, VPN, atau DNS pribadi di HP. ({0})', reason) };
    }
  }
  try {
    const { model } = await generate(key, { contents: [{ role: 'user', parts: [{ text: 'Balas satu kata: siap' }] }] });
    return { status: 'ok', message: tr('Key aktif dan bisa dipakai chat ({0}).', model) };
  } catch (error) {
    // Key sudah dikenali di atas; yang tersisa soal izin, saldo, kuota, atau server yang penuh.
    const refused = error instanceof HttpError && error.status < 500 && ![402, 404, 429].includes(error.status);
    return { status: refused ? 'bad' : 'limited', message: error instanceof Error ? error.message : String(error) };
  }
}
