import React, { useCallback, useState } from 'react';
import { Switch } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import { Button, Card, Chips, Columns, Input, MoneyInput, Row, Screen, T } from '../../src/modules/ui';
import { useSettingsStore } from '../../src/stores/settingsStore';
import { clearAllData, getPendingSync, upsertSettings } from '../../src/services/localDb';
import { flushToSupabase } from '../../src/services/syncQueue';
import { supabase } from '../../src/services/supabase';
import { exportBackupData, importBackupData } from '../../src/services/dataBackup';
import { syncRecurringReminders, syncSavingReminders } from '../../src/services/notificationService';
import { confirm } from '../../src/lib/confirm';
import { hasDummyData, removeDummyData, seedDummyData } from '../../src/services/devSeed';
import { toast } from '../../src/lib/toast';
import type { SyncableTable } from '../../src/types';

const TABLES: SyncableTable[] = ['wallets', 'transactions', 'transfers', 'budgets', 'recurring', 'grab_logs', 'tasks', 'saving_goals', 'saving_records', 'settings'];

const PERSONALITIES = [
  { value: 'bijak' as const, label: 'Pelatih Bijak', desc: 'Ramah, suportif, penuh motivasi.' },
  { value: 'galak' as const, label: 'Akuntan Galak', desc: 'Tegas dan langsung ke poinnya.' },
  { value: 'sarkastik' as const, label: 'Kritikus Sarkastik', desc: 'Suka me-roasting pengeluaran borosmu.' },
  { value: 'curhat' as const, label: 'Teman Curhat', desc: 'Empatik dan tidak menghakimi.' },
];

export default function SettingsScreen() {
  const s = useSettingsStore();
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const countPending = useCallback(async () => {
    try {
      const rows = await Promise.all(TABLES.map((t) => getPendingSync(t)));
      setPending(rows.reduce((n, r) => n + r.length, 0));
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { countPending(); }, [countPending]));

  const persist = async (patch: { dailyTarget?: number; hapticEnabled?: boolean }) => {
    try {
      const user = await supabase.auth.getUser();
      await upsertSettings({ id: 'user_settings', user_id: user.data.user?.id || 'default-user', daily_target: patch.dailyTarget ?? s.dailyTarget, grab_target: s.grabTarget, haptic_enabled: patch.hapticEnabled ?? s.hapticEnabled });
    } catch (e) {
      console.error(e);
    }
  };

  const sync = async () => {
    setSyncing(true);
    await flushToSupabase();
    await countPending();
    setSyncing(false);
    toast.info('Sinkronisasi selesai dijalankan.');
  };

  const wipe = () =>
    confirm('Hapus semua data?', 'Semua transaksi, dompet, budget, tabungan, dan chat di HP ini akan dihapus permanen.', () =>
      confirm('Konfirmasi terakhir', 'Tidak bisa dibatalkan.', async () => {
        await clearAllData();
        await syncSavingReminders();
        await syncRecurringReminders([]);
        await countPending();
        toast.success('Semua data telah dihapus.');
      }),
    );

  const fillDummy = async () => {
    try {
      if (await hasDummyData()) return toast.info('Data contoh sudah ada.');
      const total = await seedDummyData();
      await countPending();
      toast.success(`Data contoh terisi: ${total} transaksi.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal mengisi data contoh.');
    }
  };

  const clearDummy = () =>
    confirm('Hapus data contoh?', 'Hanya data contoh yang dihapus, catatanmu sendiri tetap ada.', async () => {
      await removeDummyData();
      await countPending();
      toast.success('Data contoh dihapus.');
    });

  return (
    <Screen title="Pengaturan" back wide>
      <Columns
        left={<>
      <Card>
        <Input label="Nama" value={s.userName} onChangeText={s.setUserName} />
        <MoneyInput label="Batas pengeluaran harian (Rp, 0 = tanpa batas)" value={s.dailyTarget} onChange={(n) => { s.setDailyTarget(n); persist({ dailyTarget: n }); }} />
      </Card>

      <Card>
        <T bold>Tampilan</T>
        <Chips options={[{ value: 'system', label: 'Ikuti sistem' }, { value: 'light', label: 'Terang' }, { value: 'dark', label: 'Gelap' }]} value={s.themeMode} onChange={s.setThemeMode} />
        <Row style={{ justifyContent: 'space-between' }}>
          <T>Getaran</T>
          <Switch value={s.hapticEnabled} onValueChange={(v) => { s.setHapticEnabled(v); if (v) Haptics.impactAsync(); persist({ hapticEnabled: v }); }} />
        </Row>
      </Card>
        </>}
        right={<>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T bold style={{ flex: 1 }}>Saran AI otomatis</T>
          <Switch value={s.autoAdvice} onValueChange={s.setAutoAdvice} />
        </Row>
        <T muted size={12}>Sekali sehari, ringkasan keuanganmu dikirim ke Google Gemini untuk dibuatkan saran.</T>
        <T size={12} muted>Gaya bicara AI</T>
        <Chips options={PERSONALITIES} value={s.aiPersonality} onChange={s.setAiPersonality} />
        <T muted size={12}>{PERSONALITIES.find((p) => p.value === s.aiPersonality)?.desc}</T>
      </Card>

      <Card>
        <T bold>Data</T>
        <T muted size={12}>{pending > 0 ? `${pending} data belum tersinkron ke cloud` : 'Semua data sudah tersinkron'}</T>
        <Button label={syncing ? 'Menyinkronkan…' : 'Sinkronkan sekarang'} variant="outline" disabled={syncing} onPress={sync} />
        <Row>
          <Button label="Ekspor" variant="outline" style={{ flex: 1 }} onPress={exportBackupData} />
          <Button label="Impor" variant="outline" style={{ flex: 1 }} onPress={() => importBackupData(countPending)} />
        </Row>
        <Button label="Hapus semua data" variant="danger" onPress={wipe} />
      </Card>

      {__DEV__ && (
        <Card>
          <T bold>Data contoh</T>
          <T muted size={12}>Hanya muncul di mode development.</T>
          <Button label="Isi data contoh" variant="outline" onPress={fillDummy} />
          <Button label="Hapus data contoh" variant="danger" onPress={clearDummy} />
        </Card>
      )}

      <Card>
        <T muted size={12}>OmniTrack · Lisensi MIT · © 2026 Faust & Gemini</T>
        <Button label="Repositori" variant="outline" onPress={() => WebBrowser.openBrowserAsync('https://github.com/faustzaki/omnitrack')} />
      </Card>
        </>}
      />
    </Screen>
  );
}
