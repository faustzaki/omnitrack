import React, { useCallback, useState } from 'react';
import { Platform, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import { ChevronRight, Database, Flash, FlaskConical, Info, Palette, Chat, User } from '../../src/modules/ui/icons';
import { Button, Card, Chips, Columns, Input, MoneyInput, Press, Row, Screen, Sheet, T, Toggle } from '../../src/modules/ui';
import { ThemePicker } from '../../src/modules/shared/ThemePicker';
import { ApiKeyForm } from '../../src/modules/shared/ApiKeyForm';
import { useSettingsStore } from '../../src/stores/settingsStore';
import { getTheme, useTheme } from '../../src/constants/theme';
import { useCompact } from '../../src/lib/layout';
import { rupiah } from '../../src/lib/format';
import { clearAllData, getPendingSync, upsertSettings } from '../../src/services/localDb';
import { syncNow, useCloudUser } from '../../src/services/cloudAccount';
import { SYNC_TABLES } from '../../src/services/syncQueue';
import { CloudAccount } from '../../src/modules/shared/CloudAccount';
import { AutoCaptureForm } from '../../src/modules/shared/AutoCaptureForm';
import { captureSupported } from '../../src/services/autoCapture';
import { canLock, lockSupported, unlock } from '../../src/services/appLock';
import { hasBuiltInDatabase, useDatabase } from '../../src/services/supabase';
import { appVersion, checkNow } from '../../src/services/appUpdate';
import { DatabaseForm } from '../../src/modules/shared/DatabaseForm';
import { exportBackupData, importBackupData } from '../../src/services/dataBackup';
import { syncRecurringReminders, syncSavingReminders } from '../../src/services/notificationService';
import { confirm } from '../../src/lib/confirm';
import { hasDummyData, removeDummyData, seedDummyChat, seedDummyData } from '../../src/services/devSeed';
import { toast } from '../../src/lib/toast';
import { tr, type Language } from '../../src/lib/i18n';
import { loadFinance } from '../../src/services/financeData';

const PERSONALITIES = [
  { value: 'bijak' as const, label: 'Pelatih Bijak', desc: 'Ramah, suportif, penuh motivasi.' },
  { value: 'galak' as const, label: 'Akuntan Galak', desc: 'Tegas dan langsung ke poinnya.' },
  { value: 'sarkastik' as const, label: 'Kritikus Sarkastik', desc: 'Suka me-roasting pengeluaran borosmu.' },
  { value: 'curhat' as const, label: 'Teman Curhat', desc: 'Empatik dan tidak menghakimi.' },
];

const LANGUAGES: { value: Language; label: string }[] = [{ value: 'id', label: 'Indonesia' }, { value: 'en', label: 'English' }];

export default function SettingsScreen() {
  const s = useSettingsStore();
  const c = useTheme();
  const compact = useCompact();
  const [open, setOpen] = useState<'profil' | 'tampilan' | 'otomatis' | 'ai' | 'data' | 'contoh' | 'tentang' | null>(null);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [checking, setChecking] = useState(false);
  const connected = !!useDatabase((d) => d.url) || hasBuiltInDatabase;
  const cloudUser = useCloudUser((u) => u.email);

  const countPending = useCallback(async () => {
    try {
      const rows = await Promise.all(SYNC_TABLES.map((t) => getPendingSync(t)));
      setPending(rows.reduce((n, r) => n + r.length, 0));
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { countPending(); }, [countPending]));

  const persist = async (patch: { dailyTarget?: number; hapticEnabled?: boolean }) => {
    try {
      await upsertSettings({ id: 'user_settings', user_id: 'default-user', daily_target: patch.dailyTarget ?? s.dailyTarget, grab_target: s.grabTarget, haptic_enabled: patch.hapticEnabled ?? s.hapticEnabled });
    } catch (e) {
      console.error(e);
    }
  };

  const sync = async () => {
    setSyncing(true);
    const { ok, message } = await syncNow();
    await countPending();
    setSyncing(false);
    if (ok) toast.success(message);
    else toast.error(message);
  };

  const changeLock = async (on: boolean) => {
    try {
      if (on && !(await canLock())) return toast.error(tr('Pasang dulu sidik jari, PIN, atau pola di setelan HP-mu.'));
      // Berlaku dua arah: mematikan kunci juga harus oleh pemiliknya.
      if (await unlock()) s.setAppLock(on);
    } catch {
      toast.error(tr('Kunci aplikasi tidak bisa diubah di HP ini.'));
    }
  };

  const wipe = () =>
    confirm(tr('Hapus semua data?'), tr('Semua transaksi, dompet, budget, tabungan, dan chat di HP ini akan dihapus permanen.') + (cloudUser ? ` ${tr('Salinan di cloud tetap ada dan kembali saat kamu menyinkronkan.')}` : ''), () =>
      confirm(tr('Konfirmasi terakhir'), tr('Tidak bisa dibatalkan.'), async () => {
        await clearAllData();
        await syncSavingReminders();
        await syncRecurringReminders([]);
        await countPending();
        toast.success(tr('Semua data telah dihapus.'));
      }),
    );

  const fillDummy = async () => {
    try {
      if (await hasDummyData()) return toast.info(tr('Data contoh sudah ada.'));
      const total = await seedDummyData();
      await countPending();
      toast.success(tr('Data contoh terisi: {0} transaksi.', total));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('Gagal mengisi data contoh.'));
    }
  };

  const clearDummy = () =>
    confirm(tr('Hapus data contoh?'), tr('Hanya data contoh yang dihapus, catatanmu sendiri tetap ada.'), async () => {
      await removeDummyData();
      await countPending();
      toast.success(tr('Data contoh dihapus.'));
    });

  const changeLanguage = async (language: Language) => {
    s.setLanguage(language);
    // Pengingat yang sudah terjadwal masih memakai bahasa lama.
    await syncSavingReminders();
    await syncRecurringReminders((await loadFinance()).recurring);
  };

  const profil = (
    <>
      <Input label={tr('Nama')} value={s.userName} onChangeText={s.setUserName} />
      <MoneyInput label={tr('Batas pengeluaran harian (Rp, 0 = tanpa batas)')} value={s.dailyTarget} onChange={(n) => { s.setDailyTarget(n); persist({ dailyTarget: n }); }} />
      {lockSupported && (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <T>{tr('Kunci aplikasi')}</T>
            <Toggle label={tr('Kunci aplikasi')} value={s.appLock} onChange={changeLock} />
          </Row>
          <T muted size={12}>{tr('Minta sidik jari, wajah, atau PIN HP saat dibuka.')}</T>
        </>
      )}
    </>
  );

  const tampilan = (
    <>
      <T size={12} muted>{tr('Bahasa')}</T>
      <Chips options={LANGUAGES} value={s.language} onChange={changeLanguage} />
      <T size={12} muted>{tr('Tata letak')}</T>
      <Chips options={[{ value: 'lengkap', label: tr('Lengkap') }, { value: 'ringkas', label: tr('Ringkas') }]} value={s.layout} onChange={s.setLayout} />
      <T muted size={12}>{s.layout === 'ringkas' ? tr('Minimalis: menu muncul sebagai pop up.') : tr('Semua menu dan ringkasan langsung terlihat.')}</T>
      <T size={12} muted>{tr('Tema')}</T>
      <ThemePicker />
      {s.themeId === 'klasik' && <Chips options={[{ value: 'system', label: tr('Ikuti sistem') }, { value: 'light', label: tr('Terang') }, { value: 'dark', label: tr('Gelap') }]} value={s.themeMode} onChange={s.setThemeMode} />}
      <Row style={{ justifyContent: 'space-between' }}>
        <T>{tr('Animasi')}</T>
        <Toggle label={tr('Animasi')} value={s.motion} onChange={s.setMotion} />
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <T>{tr('Getaran')}</T>
        <Toggle label={tr('Getaran')} value={s.hapticEnabled} onChange={(v) => { s.setHapticEnabled(v); if (v) Haptics.impactAsync(); persist({ hapticEnabled: v }); }} />
      </Row>
    </>
  );

  const ai = (
    <>
      <ApiKeyForm />
      <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} />
      <Row style={{ justifyContent: 'space-between' }}>
        <T bold style={{ flex: 1 }}>{tr('Saran AI otomatis')}</T>
        <Toggle label={tr('Saran AI otomatis')} value={s.autoAdvice} onChange={s.setAutoAdvice} />
      </Row>
      <T muted size={12}>{tr('Sekali sehari, ringkasan keuanganmu dikirim ke Google Gemini untuk dibuatkan saran.')}</T>
      <T size={12} muted>{tr('Gaya bicara AI')}</T>
      <Chips options={PERSONALITIES.map((p) => ({ ...p, label: tr(p.label) }))} value={s.aiPersonality} onChange={s.setAiPersonality} />
      <T muted size={12}>{tr(PERSONALITIES.find((p) => p.value === s.aiPersonality)?.desc ?? '')}</T>
    </>
  );

  const cadangan = (
    <>
      <DatabaseForm onConnected={countPending} />
      {connected && (
        <>
          <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} />
          <CloudAccount onSynced={countPending} />
        </>
      )}
      <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} />
      <T muted size={12}>{!connected ? tr('Belum ada database. Data hanya tersimpan di perangkat ini.') : !cloudUser ? tr('Belum masuk. Data hanya tersimpan di perangkat ini.') : pending > 0 ? tr('{0} data belum tersinkron ke cloud', pending) : tr('Semua data sudah tersinkron')}</T>
      <Button label={syncing ? tr('Menyinkronkan…') : tr('Sinkronkan sekarang')} variant="outline" disabled={syncing || !connected || !cloudUser} onPress={sync} />
      <Row>
        <Button label={tr('Ekspor')} variant="outline" style={{ flex: 1 }} onPress={exportBackupData} />
        <Button label={tr('Impor')} variant="outline" style={{ flex: 1 }} onPress={() => importBackupData(countPending)} />
      </Row>
      <Button label={tr('Hapus semua data')} variant="danger" onPress={wipe} />
    </>
  );

  const contoh = (
    <>
      <T muted size={12}>{tr('Hanya muncul di mode development.')}</T>
      <Button label={tr('Isi data contoh')} variant="outline" onPress={fillDummy} />
      <Button label={tr('Isi contoh chat AI')} variant="outline" onPress={async () => ((await seedDummyChat()) ? toast.success(tr('Contoh chat terisi. Buka halaman AI.')) : toast.info(tr('Contoh chat sudah ada.')))} />
      <Button label={tr('Hapus data contoh')} variant="danger" onPress={clearDummy} />
    </>
  );

  const tentang = (
    <>
      {!!appVersion && <T bold>{tr('Versi {0}', appVersion)}</T>}
      <T muted size={12}>{tr('OmniTrack · Lisensi MIT · © 2026 Faust & Gemini')}</T>
      {Platform.OS !== 'web' && <Button label={checking ? tr('Mengecek…') : tr('Cek pembaruan')} disabled={checking} onPress={async () => { setChecking(true); await checkNow(); setChecking(false); }} />}
      <Button label={tr('Repositori')} variant="outline" onPress={() => WebBrowser.openBrowserAsync('https://github.com/faustzaki/omnitrack')} />
    </>
  );

  if (compact) {
    const rows = [
      { key: 'profil' as const, label: tr('Profil & batas harian'), value: s.userName || (s.dailyTarget ? rupiah(s.dailyTarget) : tr('Belum diisi')), icon: User, body: profil },
      { key: 'tampilan' as const, label: tr('Tampilan'), value: tr(getTheme(s.themeId, false).name), icon: Palette, body: tampilan },
      ...(captureSupported ? [{ key: 'otomatis' as const, label: tr('Catat otomatis'), value: s.autoCapture ? tr('Aktif') : tr('Mati'), icon: Flash, body: <AutoCaptureForm /> }] : []),
      { key: 'ai' as const, label: tr('Asisten AI'), value: tr(PERSONALITIES.find((p) => p.value === s.aiPersonality)?.label ?? ''), icon: Chat, body: ai },
      { key: 'data' as const, label: tr('Data & cadangan'), value: !connected || !cloudUser ? tr('Hanya di perangkat') : pending > 0 ? tr('{0} belum sinkron', pending) : tr('Tersinkron'), icon: Database, body: cadangan },
      ...(__DEV__ ? [{ key: 'contoh' as const, label: tr('Data contoh'), value: 'Development', icon: FlaskConical, body: contoh }] : []),
      { key: 'tentang' as const, label: tr('Tentang'), value: appVersion, icon: Info, body: tentang },
    ];
    return (
      <Screen title={tr('Pengaturan')} back maxWidth={480}>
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
    <Screen title={tr('Pengaturan')} back wide>
      <Columns
        left={<>
          <Card>{profil}</Card>
          <Card>
            <T bold>{tr('Tampilan')}</T>
            {tampilan}
          </Card>
        </>}
        right={<>
          {captureSupported && <Card><AutoCaptureForm /></Card>}
          <Card>
            <T bold>{tr('Asisten AI')}</T>
            {ai}
          </Card>
          <Card>
            <T bold>{tr('Data')}</T>
            {cadangan}
          </Card>
          {__DEV__ && (
            <Card>
              <T bold>{tr('Data contoh')}</T>
              {contoh}
            </Card>
          )}
          <Card>{tentang}</Card>
        </>}
      />
    </Screen>
  );
}
