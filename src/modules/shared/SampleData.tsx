import React, { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../../constants/theme';
import { confirm } from '../../lib/confirm';
import { tr } from '../../lib/i18n';
import { dataChanged, toast } from '../../lib/toast';
import type { Finance } from '../../services/financeData';
import { loadFinance } from '../../services/financeData';
import { syncRecurringReminders, syncSavingReminders } from '../../services/notificationService';
import { hasDummyData, isDummy, removeDummyData, seedDummyChat, seedDummyData } from '../../services/sampleData';
import { Button, Card, Press, Row, T } from '../ui';
import { FlaskConical } from '../ui/icons';

/** Layar lain dan pengingat ikut menyesuaikan setelah data contoh diisi atau dihapus. */
async function refresh() {
  dataChanged();
  await syncSavingReminders();
  await syncRecurringReminders((await loadFinance()).recurring);
}

function useSample(onChanged?: () => void) {
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
      await refresh();
      onChanged?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('Gagal mengubah data contoh.'));
    } finally {
      setBusy(false);
    }
  };
  const fill = () =>
    run(async () => {
      if (await hasDummyData()) return toast.info(tr('Data contoh sudah ada.'));
      const total = await seedDummyData();
      await seedDummyChat();
      toast.success(tr('Data contoh terisi: {0} transaksi.', total));
    });
  const clear = () =>
    confirm(tr('Hapus data contoh?'), tr('Hanya data contoh yang dihapus, catatanmu sendiri tetap ada.'), () =>
      run(async () => {
        await removeDummyData();
        toast.success(tr('Data contoh dihapus.'));
      }),
    );
  return { busy, fill, clear };
}

/** Bagian di Pengaturan. */
export function SampleForm({ onChanged }: { onChanged: () => void }) {
  const { busy, fill, clear } = useSample(onChanged);
  return (
    <View style={{ gap: 10 }}>
      <T muted size={12}>{tr('Transaksi, dompet, budget, tabungan, dan chat tiruan selama tiga bulan untuk mencoba aplikasi.')}</T>
      <Button label={busy ? tr('Memproses…') : tr('Isi data contoh')} variant="outline" disabled={busy} onPress={fill} />
      <Button label={tr('Hapus data contoh')} variant="danger" disabled={busy} onPress={clear} />
    </View>
  );
}

/** Di beranda: tawaran saat masih kosong, lalu penanda selama data contoh masih ada. */
export function SampleCard({ data }: { data: Finance }) {
  const c = useTheme();
  const { busy, fill, clear } = useSample();
  if (data.txs.length === 0) return <Button label={busy ? tr('Memproses…') : tr('Coba dengan data contoh')} variant="outline" disabled={busy} onPress={fill} />;
  if (!data.txs.some(isDummy)) return null;
  return (
    <Card style={{ paddingVertical: 10 }}>
      <Row>
        <FlaskConical size={18} color={c.primary} />
        <T size={13} style={{ flex: 1 }}>{tr('Ini masih berisi data contoh.')}</T>
        <Press hitSlop={10} disabled={busy} onPress={clear}>
          <T size={13} bold color={c.primary}>{tr('Hapus')}</T>
        </Press>
      </Row>
    </Card>
  );
}
