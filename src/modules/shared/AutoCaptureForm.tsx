import React, { useEffect, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { AppState, Linking, View } from 'react-native';
import { useTheme } from '../../constants/theme';
import { tr } from '../../lib/i18n';
import { recentNotifs, refreshCapture, useCapture, type Seen } from '../../services/autoCapture';
import { localDate } from '../../lib/format';
import { useFinance } from '../../services/financeData';
import { BankApps } from './BankApps';
import { native } from '../../services/native';
import { useSettingsStore } from '../../stores/settingsStore';
import { Button, Row, T, Toggle } from '../ui';
import { Check, CircleAlert } from '../ui/icons';

/** Menyalakan pembacaan notifikasi bank dan menuntun pemberian izinnya. */
export function AutoCaptureForm() {
  const c = useTheme();
  const { autoCapture, setAutoCapture, autoSave, setAutoSave } = useSettingsStore();
  const { data, reload } = useFinance();
  const allowed = useCapture((s) => s.allowed);
  const [seen, setSeen] = useState<Seen[] | null>(null); // null: daftar ditutup

  useEffect(() => {
    refreshCapture();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refreshCapture(); });
    return () => sub.remove();
  }, []);

  const change = (on: boolean) => {
    setAutoCapture(on);
    refreshCapture();
    // Supaya OmniTrack boleh memberi tahu saat ada transaksi terdeteksi.
    if (on) Notifications.requestPermissionsAsync().catch(() => {});
    if (on && !useCapture.getState().allowed) native?.openNotificationAccess();
  };

  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T bold style={{ flex: 1 }}>{tr('Catat dari notifikasi bank')}</T>
        <Toggle label={tr('Catat dari notifikasi bank')} value={autoCapture} onChange={change} />
      </Row>
      <T muted size={12}>{tr('Pembayaran dari GoPay, OVO, DANA, ShopeePay, BCA, BRI, Mandiri, BNI, Jago, SeaBank, dan lainnya tercatat dari notifikasinya. Notifikasinya hanya dibaca di HP ini, dan aplikasi lain diabaikan.')}</T>
      {autoCapture && (allowed ? (
        <Row style={{ gap: 8 }}>
          <Check size={17} color={c.green} />
          <T size={13} color={c.green} style={{ flex: 1 }}>{tr('Aktif. Izin notifikasi sudah diberikan.')}</T>
        </Row>
      ) : (
        <>
          <Row style={{ alignItems: 'flex-start', gap: 8 }}>
            <CircleAlert size={17} color={c.amber} />
            <T size={13} color={c.amber} style={{ flex: 1 }}>{tr('Izin akses notifikasi belum diberikan.')}</T>
          </Row>
          <Button label={tr('Beri izin')} onPress={() => native?.openNotificationAccess()} />
          <T muted size={12}>{tr('Kalau tombolnya abu-abu: buka info aplikasi, ketuk ⋮ di pojok kanan atas, pilih "Izinkan setelan terbatas", lalu ulangi.')}</T>
          <Button label={tr('Buka info aplikasi')} variant="outline" onPress={() => Linking.openSettings()} />
        </>
      ))}
      {autoCapture && (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <T bold style={{ flex: 1 }}>{tr('Simpan tanpa konfirmasi')}</T>
            <Toggle label={tr('Simpan tanpa konfirmasi')} value={autoSave} onChange={setAutoSave} />
          </Row>
          <T muted size={12}>{autoSave ? tr('Transaksi langsung tersimpan saat aplikasi dibuka, asalkan dompetnya sudah ada. Sisanya tetap menunggu di beranda.') : tr('Transaksi menunggu di beranda sampai kamu tekan Simpan.')}</T>
        </>
      )}
      {autoCapture && allowed && (
        <>
          <Button label={seen ? tr('Tutup') : tr('Cek notifikasi yang masuk')} variant="outline" onPress={() => setSeen(seen ? null : recentNotifs())} />
          {seen && <T muted size={12}>{seen.length ? tr('Kalau ada transaksi yang tidak terbaca, salin teksnya supaya aturannya bisa ditambah.') : tr('Belum ada notifikasi bank atau e-wallet yang masuk. Kalau baru saja transaksi, pastikan notifikasi aplikasi banknya menyala.')}</T>}
          {seen?.map((n, i) => (
            <View key={i} style={{ gap: 3, padding: 10, borderWidth: 1, borderColor: c.border, borderRadius: Math.min(c.radius, 14) }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T bold size={12} style={{ flex: 1 }}>{n.app} · {localDate(new Date(n.time))}</T>
                <T bold size={12} color={n.read ? c.green : c.amber}>{n.read ? tr('Terbaca') : tr('Tidak dikenali')}</T>
              </Row>
              <T size={12} selectable>{n.title}</T>
              <T muted size={12} selectable>{n.text}</T>
            </View>
          ))}
        </>
      )}
      <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} />
      <T bold>{tr('Bank dan e-wallet')}</T>
      <BankApps wallets={data?.wallets ?? []} balances={data?.balances ?? {}} onSaved={reload} />
    </View>
  );
}
