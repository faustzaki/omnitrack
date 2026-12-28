import React, { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Amount, Button, Card, Chips, Empty, Grid, Input, MoneyInput, Press, Row, Screen, Sheet, T, Toggle, toOptions } from '../../../src/modules/ui';
import { useTheme } from '../../../src/constants/theme';
import { loadFinance, useFinance } from '../../../src/services/financeData';
import { removeRow, saveRow } from '../../../src/services/localDb';
import { recordRecurring, transferHint } from '../../../src/services/recurring';
import { flushToSupabase } from '../../../src/services/syncQueue';
import { syncRecurringReminders } from '../../../src/services/notificationService';
import { DEFAULT_WALLET_ID, daysLate, dueDays, firstDue, scheduleLabel, WEEKDAYS } from '../../../src/lib/finance';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, localDate, newId, parseDate, rupiah } from '../../../src/lib/format';
import { confirm } from '../../../src/lib/confirm';
import { toast } from '../../../src/lib/toast';
import type { Recurring } from '../../../src/types';
import { walletOptions } from '../../../src/modules/ui/WalletBadge';
import { tr, trName } from '../../../src/lib/i18n';

type Kind = Recurring['type'];
type Draft = { id: string | null; type: Kind; amount: number; category: string; note: string; frequency: Recurring['frequency']; days: number[]; wallet: string; to: string; fee: number; auto: boolean; custom: string };

const categories = (type: Kind): readonly string[] => (type === 'income' ? [...INCOME_CATEGORIES, 'Lainnya'] : EXPENSE_CATEGORIES);
const firstCategory = { expense: 'Tagihan', income: 'Gaji', transfer: 'Transfer' };
const dayOf = (frequency: Draft['frequency'], date: string) => (frequency === 'weekly' ? parseDate(date).getDay() : parseDate(date).getDate());
const empty = (type: Kind): Draft => ({ id: null, type, amount: 0, category: firstCategory[type], note: '', frequency: 'monthly', days: [new Date().getDate()], wallet: DEFAULT_WALLET_ID, to: '', fee: 0, auto: false, custom: '' });
const fromRow = (r: Recurring): Draft => {
  const known = r.type === 'transfer' || categories(r.type).includes(r.category);
  return { id: r.id, type: r.type, amount: r.amount, category: known ? r.category : 'Lainnya', custom: known ? '' : r.category, note: r.note ?? '', frequency: r.frequency, days: dueDays(r), wallet: r.wallet_id ?? DEFAULT_WALLET_ID, to: r.to_wallet_id ?? '', fee: r.fee ?? 0, auto: !!r.auto };
};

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

  const wallets = data?.wallets ?? [];
  const walletName = (id?: string | null) => trName(wallets.find((w) => w.id === id)?.name ?? 'Tunai');
  const name = (r: Recurring) => r.note || (r.type === 'transfer' ? tr('Pindah dana') : trName(r.category));
  const paidLabel = (r: Recurring) => tr({ expense: 'Sudah dibayar', income: 'Sudah diterima', transfer: 'Sudah dipindah' }[r.type]);
  const KINDS: { value: Kind; label: string }[] = [{ value: 'expense', label: tr('Pengeluaran') }, { value: 'income', label: tr('Pemasukan') }, { value: 'transfer', label: tr('Pindah dana') }];

  /** Tanda jatuh tempo; null kalau belum waktunya. */
  const alert = (r: Recurring) => {
    const late = daysLate(r.next_date, today);
    if (late > 0) return { color: c.red, text: tr({ expense: 'Lewat {0} hari, belum dibayar', income: 'Lewat {0} hari, belum diterima', transfer: 'Lewat {0} hari, belum dipindah' }[r.type], late) };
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
    await saveRow('recurring', { ...r } as unknown as Parameters<typeof saveRow>[1]);
    await syncRecurringReminders((await loadFinance()).recurring);
  };

  const save = async () => {
    if (!draft) return;
    const old = data?.recurring.find((r) => r.id === draft.id);
    // Jadwal yang tidak diubah tetap memakai jatuh tempo lama, supaya tanda telat tidak hilang.
    const days = [...draft.days].sort((a, b) => a - b).join(',');
    const same = old && old.frequency === draft.frequency && [...dueDays(old)].sort((a, b) => a - b).join(',') === days;
    const next_date = same ? old.next_date : firstDue(draft.frequency, draft.days, today);
    const moving = draft.type === 'transfer';
    const id = draft.id ?? newId();
    await saveRow('recurring', {
      id, type: draft.type, amount: draft.amount,
      category: (draft.category === 'Lainnya' && draft.custom.trim()) || draft.category,
      note: draft.note.trim() || null, wallet_id: draft.wallet, frequency: draft.frequency, next_date,
      anchor_day: draft.frequency === 'monthly' ? draft.days[0]! : dayOf('monthly', next_date),
      days, to_wallet_id: moving ? draft.to : null, fee: moving ? draft.fee : 0, auto: draft.auto ? 1 : 0,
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
      const undo = await recordRecurring(r, wallets);
      toast.saved(tr('Tercatat, jadwal berikutnya diperbarui.'), async () => {
        await undo();
        await syncRecurringReminders((await loadFinance()).recurring);
      });
      await done();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('Gagal menyimpan.'));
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

  const toggleDay = (n: number) => {
    if (!draft) return;
    const days = draft.days.includes(n) ? draft.days.filter((d) => d !== n) : [...draft.days, n];
    if (days.length) setDraft({ ...draft, days });
  };
  const ready = !!draft && draft.amount > 0 && (draft.type !== 'transfer' || (!!draft.to && draft.to !== draft.wallet && draft.fee < draft.amount));

  return (
    <Screen title={tr('Transaksi rutin')} back wide>
      <Chips options={KINDS.map((k) => ({ ...k, label: count(k.value, k.label) }))} value={tab} onChange={setTab} />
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
                  {r.type === 'transfer' && <T size={12} muted>{walletName(r.wallet_id)} → {walletName(r.to_wallet_id)}</T>}
                  <T size={12} muted>{tr('Berikutnya {0}', r.next_date)}{r.auto ? ` · ${tr('Otomatis')}` : ''}</T>
                </View>
                {r.type === 'transfer' ? <T bold>{rupiah(r.amount)}</T> : <Amount value={r.amount} up={r.type === 'income'} />}
              </Row>
              {due && <T bold size={12} color={due.color}>{due.text}</T>}
            </Press>
            <Button label={paidLabel(r)} disabled={busy} onPress={() => record(r)} />
          </Card>
        );
      })}
      </Grid>
      {items.length === 0 && <Card><Empty text={tr({ expense: 'Belum ada tagihan rutin.', income: 'Belum ada pemasukan rutin.', transfer: 'Belum ada pindah dana rutin. Cocok untuk DCA saham, reksa dana, atau emas.' }[tab])} /></Card>}
      <Button label={tr('Tambah jadwal')} variant="outline" onPress={() => setDraft(empty(tab))} />

      <Sheet visible={!!view && !draft} title={view ? name(view) : ''} onClose={() => setViewing(null)}>
        {view && (
          <>
            {alert(view) && <T bold color={alert(view)!.color}>{alert(view)!.text}</T>}
            {info(tr('Jenis'), KINDS.find((k) => k.value === view.type)!.label)}
            {info(tr('Nominal'), rupiah(view.amount))}
            {view.type === 'transfer' ? (
              <>
                {info(tr('Dari'), walletName(view.wallet_id))}
                {info(tr('Ke'), walletName(view.to_wallet_id))}
                {info(tr('Potongan'), rupiah(view.fee ?? 0))}
              </>
            ) : (
              <>
                {info(tr('Kategori'), trName(view.category))}
                {info(tr('Dompet'), walletName(view.wallet_id))}
              </>
            )}
            {info(tr('Jadwal'), scheduleLabel(view))}
            {info(tr('Jatuh tempo'), view.next_date)}
            {info(tr('Catat otomatis'), view.auto ? tr('Aktif') : tr('Mati'))}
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
            <Chips options={KINDS} value={draft.type} onChange={(type) => setDraft({ ...draft, type, category: firstCategory[type] })} />
            <Input label={tr('Nama')} placeholder={draft.type === 'transfer' ? tr('DCA saham, emas, …') : tr('Kos, Wifi, Gaji, …')} value={draft.note} onChangeText={(note) => setDraft({ ...draft, note })} />
            <MoneyInput label={draft.days.length > 1 ? tr('Nominal setiap kali (Rp)') : tr('Nominal (Rp)')} value={draft.amount} onChange={(amount) => setDraft({ ...draft, amount })} />
            {draft.type !== 'transfer' && (
              <>
                <T size={12} muted>{tr('Kategori')}</T>
                <Chips options={toOptions(categories(draft.type))} value={draft.category} onChange={(category) => setDraft({ ...draft, category })} />
              </>
            )}
            {draft.type !== 'transfer' && draft.category === 'Lainnya' && (
              <Input label={tr('Kategori lain')} placeholder={tr('Cicilan, Asuransi, Arisan, …')} value={draft.custom} onChangeText={(custom) => setDraft({ ...draft, custom })} maxLength={30} />
            )}
            <T size={12} muted>{draft.type === 'transfer' ? tr('Dari') : tr('Dompet')}</T>
            <Chips options={walletOptions(wallets)} value={draft.wallet} onChange={(wallet) => setDraft({ ...draft, wallet })} />
            {draft.type === 'transfer' && (
              <>
                <T size={12} muted>{tr('Ke')}</T>
                {wallets.length > 1 ? (
                  <Chips options={walletOptions(wallets.filter((w) => w.id !== draft.wallet))} value={draft.to} onChange={(to) => setDraft({ ...draft, to })} />
                ) : (
                  <T size={13} color={c.amber}>{tr('Buat dulu dompet tujuannya di menu Dompet, misalnya "Saham".')}</T>
                )}
                <MoneyInput label={tr('Potongan broker atau admin (Rp)')} value={draft.fee} onChange={(fee) => setDraft({ ...draft, fee })} />
                <T muted size={12}>
                  {draft.fee > 0 && draft.fee >= draft.amount
                    ? tr('Potongan harus lebih kecil dari nominalnya.')
                    : draft.to && draft.amount > 0
                      ? `${transferHint(draft.amount, draft.fee, walletName(draft.wallet), walletName(draft.to))} ${tr('Hanya potongannya yang dihitung pengeluaran.')}`
                      : tr('Hanya potongannya yang dihitung pengeluaran.')}
                </T>
              </>
            )}
            <Chips options={[{ value: 'monthly', label: tr('Bulanan') }, { value: 'weekly', label: tr('Mingguan') }]} value={draft.frequency} onChange={(frequency) => setDraft({ ...draft, frequency, days: [dayOf(frequency, today)] })} />
            <T size={12} muted>{draft.frequency === 'monthly' ? tr('Setiap tanggal (boleh pilih beberapa)') : tr('Hari (boleh pilih beberapa)')}</T>
            <Chips
              options={(draft.frequency === 'monthly' ? Array.from({ length: 31 }, (_, i) => i + 1) : [1, 2, 3, 4, 5, 6, 0]).map((n) => ({ value: String(n), label: draft.frequency === 'monthly' ? String(n) : tr(WEEKDAYS[n]!) }))}
              value={draft.days.map(String)}
              onChange={(day) => toggleDay(Number(day))}
            />
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={{ flex: 1 }}>{tr('Catat otomatis saat jatuh tempo')}</T>
              <Toggle label={tr('Catat otomatis saat jatuh tempo')} value={draft.auto} onChange={(auto) => setDraft({ ...draft, auto })} />
            </Row>
            <T muted size={12}>{tr('Tercatat sendiri saat aplikasi dibuka. Matikan kalau transaksinya sudah terbaca dari notifikasi bank, supaya tidak tercatat dua kali.')}</T>
            <Button label={tr('Simpan')} disabled={!ready} onPress={save} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
