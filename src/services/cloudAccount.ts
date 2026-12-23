// Akun cloud: masuk, daftar, keluar, lalu menyamakan data dua arah.
import { create } from 'zustand';
import type { AuthError } from '@supabase/supabase-js';
import { readSecret, writeSecret } from '../lib/secret';
import { dataChanged } from '../lib/toast';
import { tr } from '../lib/i18n';
import { useSettingsStore } from '../stores/settingsStore';
import { getSettingsByUser, markAllPending } from './localDb';
import { getSupabase } from './supabase';
import { flushToSupabase, pullFromSupabase, SYNC_TABLES } from './syncQueue';
import { loadFinance } from './financeData';
import { syncRecurringReminders, syncSavingReminders } from './notificationService';

/** Email yang sedang masuk; kosong berarti belum. */
export const useCloudUser = create<{ email: string }>(() => ({ email: '' }));

export async function loadCloudUser(): Promise<void> {
  const supabase = await getSupabase();
  const session = supabase && (await supabase.auth.getSession()).data.session;
  useCloudUser.setState({ email: session?.user.email ?? '' });
}

export type AccountResult = { ok: boolean; message: string };

function explain(error: AuthError): string {
  switch (error.code) {
    case 'invalid_credentials': return tr('Email atau kata sandi salah.');
    case 'email_not_confirmed': return tr('Emailmu belum dikonfirmasi. Buka tautan di email dari Supabase, lalu masuk.');
    case 'user_already_exists':
    case 'email_exists': return tr('Email itu sudah terdaftar. Pilih Masuk akun.');
    case 'weak_password': return tr('Kata sandi terlalu lemah. Pakai minimal 8 karakter.');
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return tr('Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.');
    case 'signup_disabled': return tr('Pendaftaran dimatikan di proyek Supabase ini.');
  }
  return error.name === 'AuthRetryableFetchError' ? tr('Database tidak bisa dihubungi. Periksa internetmu.') : error.message;
}

async function onSignedIn(uid: string, host: string, email: string): Promise<AccountResult> {
  // Tanda "sudah tersinkron" hanya berlaku untuk akun yang lama.
  const owner = `${uid}@${host}`;
  if ((await readSecret('sync-owner')) !== owner) {
    await markAllPending(SYNC_TABLES);
    await writeSecret('sync-owner', owner);
  }
  useCloudUser.setState({ email });
  return syncNow();
}

export async function signIn(email: string, password: string): Promise<AccountResult> {
  const supabase = await getSupabase();
  if (!supabase) return { ok: false, message: tr('Sambungkan database dulu.') };
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, message: explain(error) };
  return onSignedIn(data.user.id, hostOf(supabase), data.user.email ?? email);
}

export async function signUp(email: string, password: string): Promise<AccountResult> {
  const supabase = await getSupabase();
  if (!supabase) return { ok: false, message: tr('Sambungkan database dulu.') };
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return { ok: false, message: explain(error) };
  if (data.session && data.user) return onSignedIn(data.user.id, hostOf(supabase), data.user.email ?? email);
  // Supabase menyamarkan email yang sudah terdaftar sebagai pengguna tanpa identitas.
  if (data.user?.identities?.length === 0) return { ok: false, message: tr('Email itu sudah terdaftar. Pilih Masuk akun.') };
  return { ok: true, message: tr('Akun dibuat. Buka tautan konfirmasi di emailmu (halaman yang terbuka setelahnya boleh galat), lalu pilih Masuk akun.') };
}

const hostOf = (supabase: object) => new URL((supabase as { supabaseUrl: string }).supabaseUrl).host;

/** Data di perangkat tidak dihapus. */
export async function signOut(): Promise<void> {
  const supabase = await getSupabase();
  await supabase?.auth.signOut({ scope: 'local' });
  useCloudUser.setState({ email: '' });
}

/** Kirim yang tertunda, lalu ambil yang belum ada di perangkat ini. */
export async function syncNow(): Promise<AccountResult> {
  const sent = await flushToSupabase();
  try {
    const added = await pullFromSupabase();
    const settings = await getSettingsByUser('default-user');
    if (settings) useSettingsStore.setState({ dailyTarget: settings.daily_target, hapticEnabled: !!settings.haptic_enabled });
    await syncSavingReminders();
    await syncRecurringReminders((await loadFinance()).recurring);
    dataChanged();
    if (!sent) return { ok: false, message: tr('Sebagian data belum terkirim. Jalankan SQL terbaru di Supabase, lalu coba lagi.') };
    return { ok: true, message: added > 0 ? tr('{0} data dipulihkan dari cloud.', added) : tr('Semua data sudah tersinkron') };
  } catch (error) {
    console.error(error);
    await loadCloudUser();
    return { ok: false, message: tr('Data dari cloud belum bisa diambil. Periksa internet dan database, lalu coba lagi.') };
  }
}
