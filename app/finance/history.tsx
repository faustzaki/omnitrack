import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SlidersHorizontal, Trash2 } from '../../src/modules/ui/icons';
import { Amount, Button, Card, Chips, Empty, Input, Press, Row, Screen, Sheet, T } from '../../src/modules/ui';
import { useTheme } from '../../src/constants/theme';
import { useFinance } from '../../src/services/financeData';
import { deleteGrabLog, deleteTransaction, removeRow } from '../../src/services/localDb';
import { flushToSupabase } from '../../src/services/syncQueue';
import { confirm } from '../../src/lib/confirm';
import { localDate, rupiah } from '../../src/lib/format';
import { tr, trName, useLanguage } from '../../src/lib/i18n';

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

const HistoryRow = React.memo(function HistoryRow({ item: i, onRemove }: { item: Item; onRemove: (item: Item) => void }) {
  const c = useTheme();
  return (
    <View style={{ height: 58, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderColor: `${c.muted}26` }}>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <T numberOfLines={1}>{i.title}</T>
        <T muted size={12} numberOfLines={1}>{i.sub}</T>
      </View>
      {i.kind === 'transfer' ? <T bold muted numberOfLines={1}>{rupiah(i.amount)}</T> : <Amount value={i.amount} up={i.kind === 'income'} sign />}
      <Pressable accessibilityLabel={tr('Hapus')} onPress={() => onRemove(i)} style={{ width: 32, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Trash2 size={16} color={c.muted} />
      </Pressable>
    </View>
  );
});

export default function History() {
  const c = useTheme();
  const { data, reload } = useFinance();
  const language = useLanguage();
  const [filter, setFilter] = useState<Kind>('all');
  const [period, setPeriod] = useState<Period>('all');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(50);

  const walletName = (id?: string | null) => data?.wallets.find((w) => w.id === id)?.name ?? 'Tunai';
  const walletLabel = (id?: string | null) => trName(walletName(id));
  const items = useMemo<Item[]>(() => data
    ? [
        ...data.txs.map((t): Item => ({ id: t.id, date: t.date, title: t.note || trName(t.category), sub: `${trName(t.category)} · ${walletLabel(t.wallet_id)}`, amount: t.amount, kind: t.type, remove: () => deleteTransaction(t.id) })),
        ...data.grabLogs.map((g): Item => ({ id: g.id, date: g.date, title: g.note || tr('Narik Grab'), sub: `${tr('Log Grab lama')} · ${trName('Tunai')}`, amount: g.total_profit, kind: 'income', remove: () => deleteGrabLog(g.id) })),
        ...data.transfers.map((t): Item => ({ id: t.id, date: t.date, title: tr('Transfer'), sub: `${walletLabel(t.from_wallet_id)} → ${walletLabel(t.to_wallet_id)}`, amount: t.amount, kind: 'transfer', remove: () => removeRow('transfers', t.id) })),
      ].sort((a, b) => b.date.localeCompare(a.date))
    : [], [data, language]);

  const q = query.trim().toLowerCase();
  const from = periodStart(period);
  const shown = items.filter((i) => (filter === 'all' || i.kind === filter) && (!from || (i.date >= from && i.date <= localDate())) && (!q || `${i.title} ${i.sub}`.toLowerCase().includes(q)));
  const visible = shown.slice(0, limit);
  const active = [PERIODS.find((p) => p.value === period), KINDS.find((k) => k.value === filter)].filter((x) => x && x.value !== 'all').map((x) => tr(x!.label));
  const sum = (kind: Kind) => shown.reduce((total, i) => (i.kind === kind ? total + i.amount : total), 0);

  // Fungsinya harus tetap sama antar-render supaya memo pada baris berguna.
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const remove = useCallback((item: Item) =>
    confirm(tr('Hapus transaksi?'), `${item.title} · ${rupiah(item.amount)}`, async () => {
      await item.remove();
      await reloadRef.current();
      flushToSupabase();
    }), []);

  return (
    <Screen title={tr('Riwayat')} maxWidth={860}>
      <Row>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Input placeholder={tr('Cari catatan atau kategori')} value={query} onChangeText={setQuery} />
        </View>
        <Press accessibilityLabel={active.length ? tr('Filter: {0}', active.join(', ')) : tr('Filter')} onPress={() => setOpen(true)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: c.control, backgroundColor: active.length ? c.primary : c.card, borderWidth: c.borderWidth, borderColor: c.border }}>
          <SlidersHorizontal size={20} color={active.length ? c.onPrimary : c.text} />
        </Press>
      </Row>
      {active.length > 0 && (
        <T muted size={12}>{active.join(' · ')} · {shown.length} {tr('data · masuk')} {rupiah(sum('income'))} {tr('· keluar')} {rupiah(sum('expense'))}</T>
      )}
      <Card style={{ gap: 0, paddingVertical: 8 }}>
        {visible.map((i, idx) => (
          <View key={i.id}>
            {i.date !== visible[idx - 1]?.date && (
              <View style={{ height: 34, justifyContent: 'flex-end', paddingBottom: 4 }}>
                <T muted size={12} bold>{i.date}</T>
              </View>
            )}
            <HistoryRow item={i} onRemove={remove} />
          </View>
        ))}
        {shown.length === 0 && <Empty text={tr('Tidak ada transaksi.')} />}
        {shown.length > limit && (
          <Pressable onPress={() => setLimit(limit + 50)}>
            <T color={c.primary} style={{ textAlign: 'center', paddingVertical: 8 }}>{tr('Tampilkan lebih banyak')}</T>
          </Pressable>
        )}
      </Card>

      <Sheet visible={open} title={tr('Filter')} onClose={() => setOpen(false)}>
        <T muted size={12} bold>{tr('Waktu')}</T>
        <Chips options={PERIODS.map((o) => ({ ...o, label: tr(o.label) }))} value={period} onChange={(v) => { setPeriod(v); setLimit(50); }} />
        <T muted size={12} bold>{tr('Jenis')}</T>
        <Chips options={KINDS.map((o) => ({ ...o, label: tr(o.label) }))} value={filter} onChange={(v) => { setFilter(v); setLimit(50); }} />
        <Button label={tr('Terapkan')} onPress={() => setOpen(false)} />
        {active.length > 0 && <Button label={tr('Reset filter')} variant="outline" onPress={() => { setPeriod('all'); setFilter('all'); }} />}
      </Sheet>
    </Screen>
  );
}
