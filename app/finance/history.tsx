import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SlidersHorizontal, Trash2 } from '../../src/modules/ui/icons';
import { Button, Card, Chips, Empty, Input, Press, Row, Screen, Sheet, T } from '../../src/modules/ui';
import { useTheme } from '../../src/constants/theme';
import { useFinance } from '../../src/services/financeData';
import { deleteGrabLog, deleteTransaction, removeRow } from '../../src/services/localDb';
import { flushToSupabase } from '../../src/services/syncQueue';
import { confirm } from '../../src/lib/confirm';
import { localDate, rupiah } from '../../src/lib/format';

type Item = { id: string; date: string; title: string; sub: string; amount: number; kind: 'income' | 'expense' | 'transfer'; remove: () => Promise<void> };

type Kind = 'all' | Item['kind'];
type Period = 'all' | 'day' | 'week' | 'month';
const KINDS: { value: Kind; label: string }[] = [{ value: 'all', label: 'Semua' }, { value: 'expense', label: 'Keluar' }, { value: 'income', label: 'Masuk' }, { value: 'transfer', label: 'Transfer' }];
const PERIODS: { value: Period; label: string }[] = [{ value: 'all', label: 'Semua' }, { value: 'day', label: 'Harian' }, { value: 'week', label: 'Mingguan' }, { value: 'month', label: 'Bulanan' }];

/** Tanggal awal periode (YYYY-MM-DD). Minggu dimulai hari Senin. */
function periodStart(period: Period): string {
  const d = new Date();
  if (period === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (period === 'month') d.setDate(1);
  return period === 'all' ? '' : localDate(d);
}

export default function History() {
  const c = useTheme();
  const { data, reload } = useFinance();
  const [filter, setFilter] = useState<Kind>('all');
  const [period, setPeriod] = useState<Period>('all');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(50);

  const walletName = (id?: string | null) => data?.wallets.find((w) => w.id === id)?.name ?? 'Tunai';
  const items: Item[] = data
    ? [
        ...data.txs.map((t): Item => ({ id: t.id, date: t.date, title: t.note || t.category, sub: `${t.category} · ${walletName(t.wallet_id)}`, amount: t.amount, kind: t.type, remove: () => deleteTransaction(t.id) })),
        ...data.grabLogs.map((g): Item => ({ id: g.id, date: g.date, title: g.note || 'Narik Grab', sub: 'Log Grab lama · Tunai', amount: g.total_profit, kind: 'income', remove: () => deleteGrabLog(g.id) })),
        ...data.transfers.map((t): Item => ({ id: t.id, date: t.date, title: 'Transfer', sub: `${walletName(t.from_wallet_id)} → ${walletName(t.to_wallet_id)}`, amount: t.amount, kind: 'transfer', remove: () => removeRow('transfers', t.id) })),
      ].sort((a, b) => b.date.localeCompare(a.date))
    : [];

  const q = query.trim().toLowerCase();
  const from = periodStart(period);
  const shown = items.filter((i) => (filter === 'all' || i.kind === filter) && (!from || (i.date >= from && i.date <= localDate())) && (!q || `${i.title} ${i.sub}`.toLowerCase().includes(q)));
  const visible = shown.slice(0, limit);
  const active = [PERIODS.find((p) => p.value === period), KINDS.find((k) => k.value === filter)].filter((x) => x && x.value !== 'all').map((x) => x!.label);
  const sum = (kind: Kind) => shown.reduce((total, i) => (i.kind === kind ? total + i.amount : total), 0);

  const remove = (item: Item) =>
    confirm('Hapus transaksi?', `${item.title} · ${rupiah(item.amount)}`, async () => {
      await item.remove();
      await reload();
      flushToSupabase();
    });

  return (
    <Screen title="Riwayat" maxWidth={860}>
      <Row>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Input placeholder="Cari catatan atau kategori" value={query} onChangeText={setQuery} />
        </View>
        <Press accessibilityLabel={active.length ? `Filter: ${active.join(', ')}` : 'Filter'} onPress={() => setOpen(true)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: c.control, backgroundColor: active.length ? c.primary : c.card, borderWidth: c.borderWidth, borderColor: c.border }}>
          <SlidersHorizontal size={20} color={active.length ? c.onPrimary : c.text} />
        </Press>
      </Row>
      {active.length > 0 && (
        <T muted size={12}>{active.join(' · ')} · {shown.length} data · masuk {rupiah(sum('income'))} · keluar {rupiah(sum('expense'))}</T>
      )}
      <Card style={{ gap: 0, paddingVertical: 8 }}>
        {visible.map((i, idx) => (
          <View key={i.id}>
            {i.date !== visible[idx - 1]?.date && (
              <View style={{ height: 34, justifyContent: 'flex-end', paddingBottom: 4 }}>
                <T muted size={12} bold>{i.date}</T>
              </View>
            )}
            <View style={{ height: 58, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderColor: `${c.muted}26` }}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <T numberOfLines={1}>{i.title}</T>
                <T muted size={12} numberOfLines={1}>{i.sub}</T>
              </View>
              <T bold numberOfLines={1} color={i.kind === 'income' ? c.green : i.kind === 'expense' ? c.red : c.muted} style={{ textAlign: 'right', fontVariant: ['tabular-nums'] }}>
                {i.kind === 'income' ? '+' : i.kind === 'expense' ? '-' : ''}{rupiah(i.amount)}
              </T>
              <Pressable accessibilityLabel="Hapus" onPress={() => remove(i)} style={{ width: 32, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <Trash2 size={16} color={c.muted} />
              </Pressable>
            </View>
          </View>
        ))}
        {shown.length === 0 && <Empty text="Tidak ada transaksi." />}
        {shown.length > limit && (
          <Pressable onPress={() => setLimit(limit + 50)}>
            <T color={c.primary} style={{ textAlign: 'center', paddingVertical: 8 }}>Tampilkan lebih banyak</T>
          </Pressable>
        )}
      </Card>

      <Sheet visible={open} title="Filter" onClose={() => setOpen(false)}>
        <T muted size={12} bold>Waktu</T>
        <Chips options={PERIODS} value={period} onChange={(v) => { setPeriod(v); setLimit(50); }} />
        <T muted size={12} bold>Jenis</T>
        <Chips options={KINDS} value={filter} onChange={(v) => { setFilter(v); setLimit(50); }} />
        <Button label="Terapkan" onPress={() => setOpen(false)} />
        {active.length > 0 && <Button label="Reset filter" variant="outline" onPress={() => { setPeriod('all'); setFilter('all'); }} />}
      </Sheet>
    </Screen>
  );
}
