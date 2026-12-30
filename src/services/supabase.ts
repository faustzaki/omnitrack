import 'react-native-url-polyfill/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { create } from 'zustand';
import { readSecret, writeSecret } from '../lib/secret';
import { tr } from '../lib/i18n';

// Database cloud bersifat pilihan. APK rilis membawa alamat dan kunci publik (anon/publishable)
// proyek pemiliknya; data tetap terkunci per akun oleh aturan RLS di supabase/schema.sql.
// Pengguna lain bisa mengganti dengan proyeknya sendiri di Pengaturan. Kunci rahasia dan key
// Gemini tidak pernah ditanam, karena APK-nya bisa diunduh siapa saja.

const ENV = { url: process.env.EXPO_PUBLIC_SUPABASE_URL || '', key: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '' };

type Database = { url: string; key: string };

/** Database yang diisi pengguna; kosong berarti memakai bawaan (kalau ada). */
export const useDatabase = create<Database>(() => ({ url: '', key: '' }));

let loading: Promise<void> | null = null;
export function loadDatabase(): Promise<void> {
  loading ??= (async () => {
    const [url, key] = await Promise.all([readSecret('supabase-url'), readSecret('supabase-key')]);
    if (url && key) useDatabase.setState({ url, key });
  })();
  return loading;
}

const active = (): Database => {
  const saved = useDatabase.getState();
  return saved.url ? saved : ENV;
};
export const hasBuiltInDatabase = !!(ENV.url && ENV.key);

const SESSION_STORE = { getItem: async (k: string) => (await readSecret(k)) || null, setItem: writeSecret, removeItem: (k: string) => writeSecret(k, '') };

let cached: { id: string; client: SupabaseClient } | null = null;

/** Null kalau database belum disambungkan; data tetap aman di perangkat. */
export async function getSupabase(): Promise<SupabaseClient | null> {
  await loadDatabase();
  const { url, key } = active();
  if (!url || !key) return null;
  const id = `${url} ${key}`;
  if (cached?.id !== id) {
    // Sesi disimpan terenkripsi dan diperbarui saat dipakai, jadi tidak perlu penyegar di latar.
    const auth = { storage: SESSION_STORE, storageKey: `session-${new URL(url).host}`, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false };
    cached = { id, client: createClient(url, key, { auth }) };
  }
  return cached.client;
}

export async function saveDatabase(url: string, key: string): Promise<void> {
  await writeSecret('supabase-url', url);
  await writeSecret('supabase-key', key);
  useDatabase.setState({ url, key });
}

/** Kunci rahasia melewati semua aturan akses, jadi tidak boleh dipakai di aplikasi. */
function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  try {
    return JSON.parse(atob(key.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role';
  } catch {
    return false;
  }
}

/** Menerima alamat proyek apa adanya, termasuk dengan garis miring atau /rest/v1 di belakang. */
export const cleanUrl = (raw: string) => raw.trim().match(/^https:\/\/[^/\s]+/)?.[0] ?? '';

export type DatabaseCheck = { status: 'ok' | 'schema' | 'bad' | 'offline'; message: string };

/** Membaca satu tabel, jadi yang diuji alamat, kunci, dan tabelnya sekaligus. Kosong: cek yang aktif. */
export async function checkDatabase(typed?: Database): Promise<DatabaseCheck> {
  await loadDatabase();
  const { url, key } = typed ?? active();
  if (!cleanUrl(url) || !key) return { status: 'bad', message: tr('Isi alamat proyek (https://…) dan kuncinya.') };
  if (isSecretKey(key)) return { status: 'bad', message: tr('Itu kunci rahasia. Pakai kunci anon atau publishable.') };
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 15000);
  try {
    const res = await fetch(`${cleanUrl(url)}/rest/v1/recurring?select=id,days&limit=1`, {
      headers: { apikey: key, ...(key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` }) },
      signal: abort.signal,
    });
    if (res.ok) return { status: 'ok', message: tr('Database tersambung.') };
    // 400: tabelnya ada, tetapi kolom versi 1.7 belum.
    if (res.status === 404 || res.status === 400) return { status: 'schema', message: tr('Tersambung, tetapi tabelnya belum ada atau versi lama. Jalankan SQL terbaru di Supabase, lalu cek lagi.') };
    if (res.status === 401 || res.status === 403) return { status: 'bad', message: tr('Kunci ditolak. Salin ulang dari Supabase.') };
    return { status: 'bad', message: tr('Database menjawab galat {0}. Coba lagi.', res.status) };
  } catch {
    return { status: 'offline', message: tr('Database tidak bisa dihubungi. Periksa alamat dan internet; proyek yang dijeda juga tidak menjawab.') };
  } finally {
    clearTimeout(timer);
  }
}
