import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../constants/theme';
import type { BankDraft } from '../../lib/bankNotif';
import { localDate, rupiah } from '../../lib/format';
import { tr, trName } from '../../lib/i18n';
import { dataChanged, toast } from '../../lib/toast';
import { canSave, dismissDrafts, saveDrafts, useCapture, walletFor } from '../../services/autoCapture';
import type { Finance } from '../../services/financeData';
import { flushToSupabase } from '../../services/syncQueue';
import { Amount, Button, Card, Press, Row, Sheet, T } from '../ui';
import { ChevronRight, Flash } from '../ui/icons';

/** Transaksi dari notifikasi bank yang menunggu persetujuan. */
export function DetectedCard({ data }: { data: Finance }) {
  const c = useTheme();
  const router = useRouter();
  const drafts = useCapture((s) => s.drafts);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (drafts.length === 0) setOpen(false);
  }, [drafts.length]);

  if (drafts.length === 0) return null;
  const savable = drafts.filter((d) => canSave(d, data.wallets));

  const save = async (list: BankDraft[]) => {
    if (busy) return;
    setBusy(true);
    try {
      const undos = await saveDrafts(list, data.wallets);
      toast.saved(undos.length > 1 ? tr('{0} transaksi tersimpan.', undos.length) : tr('Transaksi berhasil tersimpan.'), async () => {
        for (const undo of undos) await undo();
      });
      flushToSupabase();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('Gagal menyimpan.'));
    } finally {
      dataChanged();
      setBusy(false);
    }
  };

  return (
    <>
      <Card style={{ borderColor: c.primary }}>
        <Press accessibilityLabel={tr('{0} transaksi terdeteksi', drafts.length)} onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Flash size={18} color={c.primary} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T bold>{tr('{0} transaksi terdeteksi', drafts.length)}</T>
            <T muted size={12} numberOfLines={1}>{tr('Ketuk untuk memeriksa dan menyimpan.')}</T>
          </View>
          <ChevronRight size={18} color={c.muted} />
        </Press>
      </Card>

      <Sheet visible={open} title={tr('Transaksi terdeteksi')} onClose={() => setOpen(false)}>
        <T muted size={12}>{tr('Dibaca dari notifikasi di HP ini. Belum ada yang tersimpan.')}</T>
        {drafts.map((d) => {
          const wallet = data.wallets.find((w) => w.id === walletFor(d, data.wallets));
          return (
            <View key={d.id} style={{ gap: 10, padding: 12, borderWidth: 1, borderColor: c.border, borderRadius: Math.min(c.radius, 16), backgroundColor: c.field }}>
              <Row>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T bold numberOfLines={1}>{d.note}</T>
                  <T muted size={12} numberOfLines={1}>{d.type === 'transfer' ? tr('Pindah dana') : `${d.app} · ${trName(d.category)} · ${trName(wallet?.name ?? 'Tunai')}`} · {localDate(new Date(d.time))}</T>
                </View>
                {d.type === 'transfer' ? <T bold>{rupiah(d.amount)}</T> : <Amount value={d.amount} up={d.type === 'income'} sign />}
              </Row>
              {!canSave(d, data.wallets) && <T size={12} color={c.amber}>{tr('Buat dulu dompet {0} dan {1} di menu Dompet.', d.wallet, d.to!.wallet)}</T>}
              <Row style={{ gap: 8 }}>
                <Button label={tr('Simpan')} disabled={busy || !canSave(d, data.wallets)} style={{ flex: 1 }} onPress={() => save([d])} />
                {d.type !== 'transfer' && <Button label={tr('Ubah')} variant="outline" disabled={busy} style={{ flex: 1 }} onPress={() => { setOpen(false); router.navigate({ pathname: '/finance/transaction', params: { detected: d.id } }); }} />}
                <Button label={tr('Abaikan')} variant="outline" disabled={busy} style={{ flex: 1 }} onPress={() => dismissDrafts([d])} />
              </Row>
            </View>
          );
        })}
        {savable.length > 1 && <Button label={tr('Simpan semua')} disabled={busy} onPress={() => save(savable)} />}
      </Sheet>
    </>
  );
}
