import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { confirm } from '../../src/lib/confirm';
import { Pressable, View } from 'react-native';
import { Button, Card, Chips, Empty, MoneyInput, Progress, Row, Screen, Sheet, T, toOptions } from '../../src/modules/ui';
import { TradeDown } from '../../src/modules/ui/icons';
import { useTheme } from '../../src/constants/theme';
import { useFinance } from '../../src/services/financeData';
import { removeRow, saveRow } from '../../src/services/localDb';
import { flushToSupabase } from '../../src/services/syncQueue';
import { monthKey, monthSummary } from '../../src/lib/finance';
import { EXPENSE_CATEGORIES, rupiah } from '../../src/lib/format';
import { toast } from '../../src/lib/toast';

export default function BudgetScreen() {
  const c = useTheme();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const { data, reload } = useFinance();
  const [editing, setEditing] = useState<{ category: string; amount: number } | null>(null);
  const spent = monthSummary(data?.txs ?? [], monthKey(new Date())).byCategory;
  const existing = data?.budgets.find((b) => b.category === editing?.category);

  const done = async () => {
    setEditing(null);
    await reload();
    flushToSupabase();
  };

  return (
    <Screen title="Budget bulanan" back>
      <Card>
        {data?.budgets.map((b) => {
          const used = spent[b.category] ?? 0;
          const ratio = used / b.amount;
          return (
            <Pressable key={b.id} onPress={() => setEditing({ category: b.category, amount: b.amount })} style={{ gap: 6, padding: 8, borderRadius: 10, backgroundColor: focus === b.id ? `${c.primary}26` : 'transparent' }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T bold>{b.category}</T>
                <T size={12} muted>{rupiah(used)} / {rupiah(b.amount)}</T>
              </Row>
              <Progress ratio={ratio} color={ratio > 1 ? c.red : ratio >= 0.8 ? c.amber : c.primary} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                {ratio > 1 && <TradeDown size={15} color={c.red} strokeWidth={2} />}
                <T size={12} color={ratio > 1 ? c.red : c.muted}>{ratio > 1 ? `Lewat ${rupiah(used - b.amount)}` : `Sisa ${rupiah(b.amount - used)}`}</T>
              </View>
            </Pressable>
          );
        })}
        {!data?.budgets.length && <Empty text="Belum ada budget. Atur batas per kategori supaya dapat peringatan." />}
      </Card>
      <Button label="Tambah budget" onPress={() => setEditing({ category: 'Makanan', amount: 0 })} />

      <Sheet visible={!!editing} title="Budget kategori" onClose={() => setEditing(null)}>
        {editing && (
          <>
            <Chips options={toOptions(EXPENSE_CATEGORIES)} value={editing.category} onChange={(category) => setEditing({ category, amount: data?.budgets.find((b) => b.category === category)?.amount ?? editing.amount })} />
            <MoneyInput label="Batas per bulan (Rp)" value={editing.amount} onChange={(amount) => setEditing({ ...editing, amount })} />
            <Button label="Simpan" disabled={editing.amount <= 0} onPress={async () => {
              const id = `budget-${editing.category}`;
              const before = data?.budgets.find((b) => b.id === id);
              await saveRow('budgets', { id, category: editing.category, amount: editing.amount });
              toast.saved(`Budget ${editing.category} berhasil tersimpan.`, () =>
                before ? saveRow('budgets', { id, category: before.category, amount: before.amount }) : removeRow('budgets', id),
              );
              done();
            }} />
            {existing && <Button label="Hapus budget" variant="danger" onPress={() => confirm('Hapus budget?', `Batas bulanan ${existing.category} akan dihapus.`, async () => { await removeRow('budgets', existing.id); done(); })} />}
          </>
        )}
      </Sheet>
    </Screen>
  );
}
