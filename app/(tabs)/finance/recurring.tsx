import React, { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Amount, Button, Card, Chips, Empty, Grid, Input, MoneyInput, Press, Row, Screen, Sheet, T, toOptions } from '../../../src/modules/ui';
import { useTheme } from '../../../src/constants/theme';
import { loadFinance, useFinance } from '../../../src/services/financeData';
import { deleteTransaction, insertTransaction, removeRow, saveRow } from '../../../src/services/localDb';
import { flushToSupabase } from '../../../src/services/syncQueue';
import { syncRecurringReminders } from '../../../src/services/notificationService';
import { DEFAULT_WALLET_ID, daysLate, firstDue, nextDate, scheduleLabel, WEEKDAYS } from '../../../src/lib/finance';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, localDate, newId, parseDate, rupiah } from '../../../src/lib/format';
import { confirm } from '../../../src/lib/confirm';
import { toast } from '../../../src/lib/toast';
import type { Recurring } from '../../../src/types';
import { walletOptions } from '../../../src/modules/ui/WalletBadge';
import { tr, trName } from '../../../src/lib/i18n';

type Kind = 'expense' | 'income';
type Draft = { id: string | null; type: Kind; amount: number; category: string; note: string; frequency: 'weekly' | 'monthly'; day: number; wallet: string; custom: string };

const categories = (type: Kind): readonly string[] => (type === 'expense' ? EXPENSE_CATEGORIES : [...INCOME_CATEGORIES, 'Lainnya']);
const dayOf = (frequency: Draft['frequency'], date: string) => (frequency === 'weekly' ? parseDate(date).getDay() : parseDate(date).getDate());
const empty = (type: Kind): Draft => ({ id: null, type, amount: 0, category: type === 'expense' ? 'Tagihan' : 'Gaji', note: '', frequency: 'monthly', day: new Date().getDate(), wallet: DEFAULT_WALLET_ID, custom: '' });
const fromRow = (r: Recurring): Draft => {
  const known = categories(r.type).includes(r.category);
  return { id: r.id, type: r.type, amount: r.amount, category: known ? r.category : 'Lainnya', custom: known ? '' : r.category, note: r.note ?? '', frequency: r.frequency, day: r.frequency === 'weekly' ? parseDate(r.next_date).getDay() : r.anchor_day, wallet: r.wallet_id ?? DEFAULT_WALLET_ID };
};
const rowOf = (r: Recurring) => ({ id: r.id, type: r.type, amount: r.amount, category: r.category, note: r.note, wallet_id: r.wallet_id, frequency: r.frequency, next_date: r.next_date, anchor_day: r.anchor_day, created_at: r.created_at });

export default function RecurringScreen() {
  const c = useTheme();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const { data, reload } = useFinance();
  const [tab, setTab] = useState<Kind>('expense');
  const [viewing, setViewing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const all = [...(data?.recurring ?? [])].sort((a, b) => a.next_date.localeCompare(b.next_date));
  const items = all.filter((r) => r.type === tab);
  const view = all.find((r) => r.id === viewing);
  const today = localDate();

  // Datang dari pengingat: buka tab tempat jadwalnya berada.
  const focused = data?.recurring.find((r) => r.id === focus)?.type;
  useEffect(() => {
    if (focused) setTab(focused);
  }, [focus, focused]);

  const name = (r: Recurring) => r.note || trName(r.category);
  const paidLabel = (r: Recurring) => (r.type === 'expense' ? tr('Sudah dibayar') : tr('Sudah diterima'));

  /** Tanda jatuh tempo; null kalau belum waktunya. */
  const alert = (r: Recurring) => {
    const late = daysLate(r.next_date, today);
    if (late > 0) return { color: c.red, text: tr(r.type === 'expense' ? 'Lewat {0} hari, belum dibayar' : 'Lewat {0} hari, belum diterima', late) };
    if (late === 0) return { color: c.amber, text: tr('Jatuh tempo hari ini') };
    return null;
  };

  const count = (type: Kind, label: string) => {
    const late = all.filter((r) => r.type === type && r.next_date < today).length;
    return late ? `${label} · ${tr('{0} telat', late)}` : label;
  };

  const done = async () => {
    setDraft(null);
    setViewing(null);
    await reload();
    syncRecurringReminders((await loadFinance()).recurring);
    flushToSupabase();
  };

  const restore = async (r: Recurring) => {
    await saveRow('recurring', rowOf(r));
    await syncRecurringReminders((await loadFinance()).recurring);
  };

  const save = async () => {
    if (!draft) return;
    const old = data?.recurring.find((r) => r.id === draft.id);
    // Jadwal yang tidak diubah tetap memakai jatuh tempo lama, supaya tanda telat tidak hilang.
    const same = old && old.frequency === draft.frequency && fromRow(old).day === draft.day;
    const next_date = same ? old.next_date : firstDue(draft.frequency, draft.day, today);
    const id = draft.id ?? newId();
    await saveRow('recurring', {
      id, type: draft.type, amount: draft.amount,
      category: (draft.category === 'Lainnya' && draft.custom.trim()) || draft.category,
      note: draft.note.trim() || null, wallet_id: draft.wallet, frequency: draft.frequency, next_date,
      anchor_day: draft.frequency === 'monthly' ? draft.day : dayOf('monthly', next_date),
      ...(old && { created_at: old.created_at }),
    });
    setTab(draft.type);
    toast.saved(tr('Jadwal rutin berhasil tersimpan.'), async () => {
      if (old) return restore(old);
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
      await saveRow('recurring', { ...rowOf(r), next_date: nextDate(r.next_date, r.frequency, r.anchor_day) });
      toast.saved(tr('Tercatat, jadwal berikutnya diperbarui.'), async () => {
        await deleteTransaction(txId);
        await restore(r);
      });
      await done();
    } finally {
      setBusy(false);
    }
  };

  const remove = (r: Recurring) =>
    confirm(tr('Hapus jadwal?'), name(r), async () => {
      await removeRow('recurring', r.id);
      toast.deleted(tr('Jadwal {0} berhasil dihapus.', name(r)), () => restore(r));
      done();
    });

  const info = (label: string, value: string) => (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <T muted size={13}>{label}</T>
      <T size={13} bold style={{ flexShrink: 1, textAlign: 'right' }}>{value}</T>
    </Row>
  );

  return (
    <Screen title={tr('Transaksi rutin')} back wide>
      <Chips options={[{ value: 'expense', label: count('expense', tr('Pengeluaran')) }, { value: 'income', label: count('income', tr('Pemasukan')) }]} value={tab} onChange={setTab} />
      <Grid>
      {items.map((r) => {
        const due = alert(r);
        return (
          <Card key={r.id} style={due ? { borderColor: due.color, borderWidth: 1.5 } : focus === r.id ? { borderColor: c.primary, borderWidth: 2 } : undefined}>
            <Press accessibilityLabel={tr('Lihat detail {0}', name(r))} onPress={() => setViewing(r.id)} style={{ gap: 6 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T bold>{name(r)}</T>
                  <T size={12} muted>{scheduleLabel(r)}</T>
                  <T size={12} muted>{tr('Berikutnya {0}', r.next_date)}</T>
                </View>
                <Amount value={r.amount} up={r.type === 'income'} />
              </Row>
              {due && <T bold size={12} color={due.color}>{due.text}</T>}
            </Press>
            <Button label={paidLabel(r)} disabled={busy} onPress={() => record(r)} />
          </Card>
        );
      })}
      </Grid>
      {items.length === 0 && <Card><Empty text={tab === 'expense' ? tr('Belum ada tagihan rutin.') : tr('Belum ada pemasukan rutin.')} /></Card>}
      <Button label={tr('Tambah jadwal')} variant="outline" onPress={() => setDraft(empty(tab))} />

      <Sheet visible={!!view && !draft} title={view ? name(view) : ''} onClose={() => setViewing(null)}>
        {view && (
          <>
            {alert(view) && <T bold color={alert(view)!.color}>{alert(view)!.text}</T>}
            {info(tr('Jenis'), view.type === 'expense' ? tr('Pengeluaran') : tr('Pemasukan'))}
            {info(tr('Nominal'), rupiah(view.amount))}
            {info(tr('Kategori'), trName(view.category))}
            {info(tr('Dompet'), trName(data?.wallets.find((w) => w.id === view.wallet_id)?.name ?? 'Tunai'))}
            {info(tr('Jadwal'), scheduleLabel(view))}
            {info(tr('Jatuh tempo'), view.next_date)}
            <Button label={paidLabel(view)} disabled={busy} onPress={() => record(view)} />
            <Row>
              <Button label={tr('Ubah')} variant="outline" style={{ flex: 1 }} onPress={() => setDraft(fromRow(view))} />
              <Button label={tr('Hapus')} variant="danger" style={{ flex: 1 }} onPress={() => remove(view)} />
            </Row>
          </>
        )}
      </Sheet>

      <Sheet visible={!!draft} title={draft?.id ? tr('Ubah jadwal') : tr('Jadwal rutin')} onClose={() => setDraft(null)}>
        {draft && (
          <>
            <Chips options={[{ value: 'expense', label: tr('Pengeluaran') }, { value: 'income', label: tr('Pemasukan') }]} value={draft.type} onChange={(type) => setDraft({ ...draft, type, category: type === 'expense' ? 'Tagihan' : 'Gaji' })} />
            <Input label={tr('Nama')} placeholder={tr('Kos, Wifi, Gaji, …')} value={draft.note} onChangeText={(note) => setDraft({ ...draft, note })} />
            <MoneyInput label={tr('Nominal (Rp)')} value={draft.amount} onChange={(amount) => setDraft({ ...draft, amount })} />
            <T size={12} muted>{tr('Kategori')}</T>
            <Chips options={toOptions(categories(draft.type))} value={draft.category} onChange={(category) => setDraft({ ...draft, category })} />
            {draft.category === 'Lainnya' && (
              <Input label={tr('Kategori lain')} placeholder={tr('Cicilan, Asuransi, Arisan, …')} value={draft.custom} onChangeText={(custom) => setDraft({ ...draft, custom })} maxLength={30} />
            )}
            <T size={12} muted>{tr('Dompet')}</T>
            <Chips options={walletOptions(data?.wallets ?? [])} value={draft.wallet} onChange={(wallet) => setDraft({ ...draft, wallet })} />
            <Chips options={[{ value: 'monthly', label: tr('Bulanan') }, { value: 'weekly', label: tr('Mingguan') }]} value={draft.frequency} onChange={(frequency) => setDraft({ ...draft, frequency, day: dayOf(frequency, today) })} />
            <T size={12} muted>{draft.frequency === 'monthly' ? tr('Setiap tanggal') : tr('Setiap hari')}</T>
            <Chips
              options={(draft.frequency === 'monthly' ? Array.from({ length: 31 }, (_, i) => i + 1) : [1, 2, 3, 4, 5, 6, 0]).map((n) => ({ value: String(n), label: draft.frequency === 'monthly' ? String(n) : tr(WEEKDAYS[n]!) }))}
              value={String(draft.day)}
              onChange={(day) => setDraft({ ...draft, day: Number(day) })}
            />
            <Button label={tr('Simpan')} disabled={draft.amount <= 0} onPress={save} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
