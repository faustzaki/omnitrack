import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { Card, Chips, Empty, Input, Row, Screen, T } from '../../src/modules/ui';
import { useTheme } from '../../src/constants/theme';
import { useFinance } from '../../src/services/financeData';
import { deleteGrabLog, deleteTransaction, removeRow } from '../../src/services/localDb';
import { flushToSupabase } from '../../src/services/syncQueue';
import { confirm } from '../../src/lib/confirm';
import { rupiah } from '../../src/lib/format';

type Item = { id: string; date: string; title: string; sub: string; amount: number; kind: 'income' | 'expense' | 'transfer'; remove: () => Promise<void> };

export default function History() {
  const c = useTheme();
  const { data, reload } = useFinance();
  const [filter, setFilter] = useState<'all' | 'income' | 'expense' | 'transfer'>('all');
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
  const shown = items.filter((i) => (filter === 'all' || i.kind === filter) && (!q || `${i.title} ${i.sub}`.toLowerCase().includes(q)));
  const visible = shown.slice(0, limit);

  const remove = (item: Item) =>
    confirm('Hapus transaksi?', `${item.title} · ${rupiah(item.amount)}`, async () => {
      await item.remove();
      await reload();
      flushToSupabase();
    });

  return (
    <Screen title="Riwayat" maxWidth={860}>
      <Input placeholder="Cari catatan atau kategori" value={query} onChangeText={setQuery} />
      <Chips options={[{ value: 'all', label: 'Semua' }, { value: 'expense', label: 'Keluar' }, { value: 'income', label: 'Masuk' }, { value: 'transfer', label: 'Transfer' }]} value={filter} onChange={setFilter} />
      <Card>
        {visible.map((i, idx) => (
          <View key={i.id} style={{ gap: 6 }}>
            {i.date !== visible[idx - 1]?.date && <T muted size={12} bold>{i.date}</T>}
            <Row>
              <View style={{ flex: 1 }}>
                <T numberOfLines={1}>{i.title}</T>
                <T muted size={12}>{i.sub}</T>
              </View>
              <T bold color={i.kind === 'income' ? c.green : i.kind === 'expense' ? c.red : c.muted}>
                {i.kind === 'income' ? '+' : i.kind === 'expense' ? '-' : ''}{rupiah(i.amount)}
              </T>
              <Pressable accessibilityLabel="Hapus" hitSlop={10} onPress={() => remove(i)}>
                <Trash2 size={16} color={c.muted} />
              </Pressable>
            </Row>
          </View>
        ))}
        {shown.length === 0 && <Empty text="Tidak ada transaksi." />}
        {shown.length > limit && (
          <Pressable onPress={() => setLimit(limit + 50)}>
            <T color={c.primary} style={{ textAlign: 'center', paddingVertical: 8 }}>Tampilkan lebih banyak</T>
          </Pressable>
        )}
      </Card>
    </Screen>
  );
}
