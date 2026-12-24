import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Amount, Button, Card, Chips, DateField, Empty, Grid, Input, MoneyInput, Row, Screen, Sheet, T, toOptions } from '../../../src/modules/ui';
import { useTheme } from '../../../src/constants/theme';
import { loadFinance, useFinance } from '../../../src/services/financeData';
import { deleteTransaction, insertTransaction, removeRow, saveRow } from '../../../src/services/localDb';
import { flushToSupabase } from '../../../src/services/syncQueue';
import { syncRecurringReminders } from '../../../src/services/notificationService';
import { DEFAULT_WALLET_ID, nextDate } from '../../../src/lib/finance';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, localDate, newId, parseDate } from '../../../src/lib/format';
import { confirm } from '../../../src/lib/confirm';
import { toast } from '../../../src/lib/toast';
import type { Recurring } from '../../../src/types';
import { walletOptions } from '../../../src/modules/ui/WalletBadge';
import { tr, trName } from '../../../src/lib/i18n';

type Draft = { type: 'expense' | 'income'; amount: number; category: string; note: string; frequency: 'weekly' | 'monthly'; next_date: string; wallet: string; custom: string };
const empty = (): Draft => ({ type: 'expense', amount: 0, category: 'Tagihan', note: '', frequency: 'monthly', next_date: localDate(), wallet: DEFAULT_WALLET_ID, custom: '' });

export default function RecurringScreen() {
  const c = useTheme();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const { data, reload } = useFinance();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const items = [...(data?.recurring ?? [])].sort((a, b) => a.next_date.localeCompare(b.next_date));
  const today = localDate();

  const done = async () => {
    setDraft(null);
    await reload();
    syncRecurringReminders((await loadFinance()).recurring);
    flushToSupabase();
  };

  const save = async () => {
    if (!draft) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.next_date)) return toast.error(tr('Format tanggal YYYY-MM-DD.'));
    const id = newId();
    const category = (draft.category === 'Lainnya' && draft.custom.trim()) || draft.category;
    await saveRow('recurring', {
      id, type: draft.type, amount: draft.amount, category, note: draft.note.trim() || null,
      wallet_id: draft.wallet, frequency: draft.frequency, next_date: draft.next_date, anchor_day: parseDate(draft.next_date).getDate(),
    });
    toast.saved(tr('Jadwal rutin berhasil tersimpan.'), async () => {
      await removeRow('recurring', id);
      await syncRecurringReminders((await loadFinance()).recurring);
    });
    done();
  };

  const record = async (r: Recurring) => {
    if (busy) return;
    setBusy(true);
    try {
      const txId = newId();
      await insertTransaction({ id: txId, user_id: 'default-user', type: r.type, amount: r.amount, category: r.category, note: r.note, date: today, wallet_id: r.wallet_id });
      await saveRow('recurring', { id: r.id, type: r.type, amount: r.amount, category: r.category, note: r.note, wallet_id: r.wallet_id, frequency: r.frequency, next_date: nextDate(r.next_date, r.frequency, r.anchor_day), anchor_day: r.anchor_day, created_at: r.created_at });
      toast.saved(tr('Tercatat, jadwal berikutnya diperbarui.'), async () => {
        await deleteTransaction(txId);
        await saveRow('recurring', { id: r.id, type: r.type, amount: r.amount, category: r.category, note: r.note, wallet_id: r.wallet_id, frequency: r.frequency, next_date: r.next_date, anchor_day: r.anchor_day, created_at: r.created_at });
        await syncRecurringReminders((await loadFinance()).recurring);
      });
      await done();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={tr('Transaksi rutin')} back wide>
      <Grid>
      {items.map((r) => (
        <Card key={r.id} style={focus === r.id ? { borderColor: c.primary, borderWidth: 2 } : undefined}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <T bold>{r.note || trName(r.category)}</T>
              <T size={12} color={r.next_date <= today ? c.amber : c.muted}>
                {r.frequency === 'monthly' ? tr('Bulanan') : tr('Mingguan')} {tr('· berikutnya')} {r.next_date}
              </T>
            </View>
            <Amount value={r.amount} up={r.type === 'income'} />
          </Row>
          <Row>
            <Button label={r.type === 'expense' ? tr('Sudah dibayar') : tr('Sudah diterima')} style={{ flex: 1 }} disabled={busy} onPress={() => record(r)} />
            <Button label={tr('Hapus')} variant="danger" onPress={() => confirm(tr('Hapus jadwal?'), r.note || trName(r.category), async () => { await removeRow('recurring', r.id); toast.deleted(tr('Jadwal {0} berhasil dihapus.', r.note || trName(r.category)), async () => { await saveRow('recurring', { ...r }); await syncRecurringReminders((await loadFinance()).recurring); }); done(); })} />
          </Row>
        </Card>
      ))}
      </Grid>
      {items.length === 0 && <Card><Empty text={tr('Tambahkan tagihan atau gaji rutin supaya diingatkan.')} /></Card>}
      <Button label={tr('Tambah jadwal')} variant="outline" onPress={() => setDraft(empty())} />

      <Sheet visible={!!draft} title={tr('Jadwal rutin')} onClose={() => setDraft(null)}>
        {draft && (
          <>
            <Chips options={[{ value: 'expense', label: tr('Pengeluaran') }, { value: 'income', label: tr('Pemasukan') }]} value={draft.type} onChange={(type) => setDraft({ ...draft, type, category: type === 'expense' ? 'Tagihan' : 'Gaji' })} />
            <Input label={tr('Nama')} placeholder={tr('Kos, Wifi, Gaji, …')} value={draft.note} onChangeText={(note) => setDraft({ ...draft, note })} />
            <MoneyInput label={tr('Nominal (Rp)')} value={draft.amount} onChange={(amount) => setDraft({ ...draft, amount })} />
            <T size={12} muted>{tr('Kategori')}</T>
            <Chips options={toOptions(draft.type === 'expense' ? EXPENSE_CATEGORIES : [...INCOME_CATEGORIES, 'Lainnya'])} value={draft.category} onChange={(category) => setDraft({ ...draft, category })} />
            {draft.category === 'Lainnya' && (
              <Input label={tr('Kategori lain')} placeholder={tr('Cicilan, Asuransi, Arisan, …')} value={draft.custom} onChangeText={(custom) => setDraft({ ...draft, custom })} maxLength={30} />
            )}
            <T size={12} muted>{tr('Dompet')}</T>
            <Chips options={walletOptions(data?.wallets ?? [])} value={draft.wallet} onChange={(wallet) => setDraft({ ...draft, wallet })} />
            <Chips options={[{ value: 'monthly', label: tr('Bulanan') }, { value: 'weekly', label: tr('Mingguan') }]} value={draft.frequency} onChange={(frequency) => setDraft({ ...draft, frequency })} />
            <DateField label={tr('Jatuh tempo berikutnya')} value={draft.next_date} onChange={(next_date) => setDraft({ ...draft, next_date })} />
            <Button label={tr('Simpan')} disabled={draft.amount <= 0} onPress={save} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
