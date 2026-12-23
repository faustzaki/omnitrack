import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import { ChevronRight, Database, FlaskConical, Info, Palette, Chat, User } from '../../src/modules/ui/icons';
import { Button, Card, Chips, Columns, Input, MoneyInput, Press, Row, Screen, Sheet, T, Toggle } from '../../src/modules/ui';
import { ThemePicker } from '../../src/modules/shared/ThemePicker';
import { ApiKeyForm } from '../../src/modules/shared/ApiKeyForm';
import { useSettingsStore } from '../../src/stores/settingsStore';
import { getTheme, useTheme } from '../../src/constants/theme';
import { useCompact } from '../../src/lib/layout';
import { rupiah } from '../../src/lib/format';
import { clearAllData, getPendingSync, upsertSettings } from '../../src/services/localDb';
import { flushToSupabase } from '../../src/services/syncQueue';
import { supabase } from '../../src/services/supabase';
import { exportBackupData, importBackupData } from '../../src/services/dataBackup';
import { syncRecurringReminders, syncSavingReminders } from '../../src/services/notificationService';
import { confirm } from '../../src/lib/confirm';
import { hasDummyData, removeDummyData, seedDummyChat, seedDummyData } from '../../src/services/devSeed';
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
  const c = useTheme();
  const compact = useCompact();
  const [open, setOpen] = useState<'profil' | 'tampilan' | 'ai' | 'data' | 'contoh' | 'tentang' | null>(null);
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

  const profil = (
    <>
      <Input label="Nama" value={s.userName} onChangeText={s.setUserName} />
      <MoneyInput label="Batas pengeluaran harian (Rp, 0 = tanpa batas)" value={s.dailyTarget} onChange={(n) => { s.setDailyTarget(n); persist({ dailyTarget: n }); }} />
    </>
  );

  const tampilan = (
    <>
      <T size={12} muted>Tata letak</T>
      <Chips options={[{ value: 'lengkap', label: 'Lengkap' }, { value: 'ringkas', label: 'Ringkas' }]} value={s.layout} onChange={s.setLayout} />
      <T muted size={12}>{s.layout === 'ringkas' ? 'Minimalis: menu muncul sebagai pop up.' : 'Semua menu dan ringkasan langsung terlihat.'}</T>
      <T size={12} muted>Tema</T>
      <ThemePicker />
      {s.themeId === 'klasik' && <Chips options={[{ value: 'system', label: 'Ikuti sistem' }, { value: 'light', label: 'Terang' }, { value: 'dark', label: 'Gelap' }]} value={s.themeMode} onChange={s.setThemeMode} />}
      <Row style={{ justifyContent: 'space-between' }}>
        <T>Animasi</T>
        <Toggle label="Animasi" value={s.motion} onChange={s.setMotion} />
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <T>Getaran</T>
        <Toggle label="Getaran" value={s.hapticEnabled} onChange={(v) => { s.setHapticEnabled(v); if (v) Haptics.impactAsync(); persist({ hapticEnabled: v }); }} />
      </Row>
    </>
  );

  const ai = (
    <>
      <ApiKeyForm />
      <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} />
      <Row style={{ justifyContent: 'space-between' }}>
        <T bold style={{ flex: 1 }}>Saran AI otomatis</T>
        <Toggle label="Saran AI otomatis" value={s.autoAdvice} onChange={s.setAutoAdvice} />
      </Row>
      <T muted size={12}>Sekali sehari, ringkasan keuanganmu dikirim ke Google Gemini untuk dibuatkan saran.</T>
      <T size={12} muted>Gaya bicara AI</T>
      <Chips options={PERSONALITIES} value={s.aiPersonality} onChange={s.setAiPersonality} />
      <T muted size={12}>{PERSONALITIES.find((p) => p.value === s.aiPersonality)?.desc}</T>
    </>
  );

  const cadangan = (
    <>
      <T muted size={12}>{pending > 0 ? `${pending} data belum tersinkron ke cloud` : 'Semua data sudah tersinkron'}</T>
      <Button label={syncing ? 'Menyinkronkan…' : 'Sinkronkan sekarang'} variant="outline" disabled={syncing} onPress={sync} />
      <Row>
        <Button label="Ekspor" variant="outline" style={{ flex: 1 }} onPress={exportBackupData} />
        <Button label="Impor" variant="outline" style={{ flex: 1 }} onPress={() => importBackupData(countPending)} />
      </Row>
      <Button label="Hapus semua data" variant="danger" onPress={wipe} />
    </>
  );

  const contoh = (
    <>
      <T muted size={12}>Hanya muncul di mode development.</T>
      <Button label="Isi data contoh" variant="outline" onPress={fillDummy} />
      <Button label="Isi contoh chat AI" variant="outline" onPress={async () => ((await seedDummyChat()) ? toast.success('Contoh chat terisi. Buka halaman AI.') : toast.info('Contoh chat sudah ada.'))} />
      <Button label="Hapus data contoh" variant="danger" onPress={clearDummy} />
    </>
  );

  const tentang = (
    <>
      <T muted size={12}>OmniTrack · Lisensi MIT · © 2026 Faust & Gemini</T>
      <Button label="Repositori" variant="outline" onPress={() => WebBrowser.openBrowserAsync('https://github.com/faustzaki/omnitrack')} />
    </>
  );

  if (compact) {
    const rows = [
      { key: 'profil' as const, label: 'Profil & batas harian', value: s.userName || (s.dailyTarget ? rupiah(s.dailyTarget) : 'Belum diisi'), icon: User, body: profil },
      { key: 'tampilan' as const, label: 'Tampilan', value: getTheme(s.themeId, false).name, icon: Palette, body: tampilan },
      { key: 'ai' as const, label: 'Asisten AI', value: PERSONALITIES.find((p) => p.value === s.aiPersonality)?.label ?? '', icon: Chat, body: ai },
      { key: 'data' as const, label: 'Data & cadangan', value: pending > 0 ? `${pending} belum sinkron` : 'Tersinkron', icon: Database, body: cadangan },
      ...(__DEV__ ? [{ key: 'contoh' as const, label: 'Data contoh', value: 'Development', icon: FlaskConical, body: contoh }] : []),
      { key: 'tentang' as const, label: 'Tentang', value: '', icon: Info, body: tentang },
    ];
    return (
      <Screen title="Pengaturan" back maxWidth={480}>
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {rows.map(({ key, label, value, icon: Icon }, i) => (
            <Press key={key} accessibilityLabel={label} onPress={() => setOpen(key)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, borderTopWidth: i ? 1 : 0, borderColor: `${c.muted}30` }}>
              <Icon size={19} color={c.primary} />
              <T style={{ flex: 1 }}>{label}</T>
              <T muted size={12} numberOfLines={1}>{value}</T>
              <ChevronRight size={18} color={c.muted} />
            </Press>
          ))}
        </Card>
        {rows.map((row) => (
          <Sheet key={row.key} visible={open === row.key} title={row.label} onClose={() => setOpen(null)}>
            {row.body}
          </Sheet>
        ))}
      </Screen>
    );
  }

  return (
    <Screen title="Pengaturan" back wide>
      <Columns
        left={<>
          <Card>{profil}</Card>
          <Card>
            <T bold>Tampilan</T>
            {tampilan}
          </Card>
        </>}
        right={<>
          <Card>
            <T bold>Asisten AI</T>
            {ai}
          </Card>
          <Card>
            <T bold>Data</T>
            {cadangan}
          </Card>
          {__DEV__ && (
            <Card>
              <T bold>Data contoh</T>
              {contoh}
            </Card>
          )}
          <Card>{tentang}</Card>
        </>}
      />
    </Screen>
  );
}
