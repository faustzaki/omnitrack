import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { confirm } from '../../../src/lib/confirm';
import { Pressable, View } from 'react-native';
import { Button, Card, Empty, MoneyInput, Progress, Row, Screen, Sheet, T } from '../../../src/modules/ui';
import { TradeDown } from '../../../src/modules/ui/icons';
import { useTheme } from '../../../src/constants/theme';
import { useFinance } from '../../../src/services/financeData';
import { removeRow, saveRow } from '../../../src/services/localDb';
import { flushToSupabase } from '../../../src/services/syncQueue';
import { monthKey, monthSummary } from '../../../src/lib/finance';
import { rupiah } from '../../../src/lib/format';
import { categoriesFor, resolveCategory } from '../../../src/lib/categories';
import { CategoryPicker } from '../../../src/modules/shared/CategoryPicker';
import { toast } from '../../../src/lib/toast';
import { tr, trName } from '../../../src/lib/i18n';

export default function BudgetScreen() {
  const c = useTheme();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const { data, reload } = useFinance();
  const [editing, setEditing] = useState<{ category: string; custom?: string; amount: number } | null>(null);
  const spent = monthSummary(data?.txs ?? [], monthKey(new Date())).byCategory;
  const existing = data?.budgets.find((b) => b.category === editing?.category);
  const categories = categoriesFor('expense', [...(data?.txs ?? []), ...(data?.budgets ?? [])]);

  const done = async () => {
    setEditing(null);
    await reload();
    flushToSupabase();
  };

  return (
    <Screen title={tr('Budget bulanan')} back>
      <Card>
        {data?.budgets.map((b) => {
          const used = spent[b.category] ?? 0;
          const ratio = used / b.amount;
          return (
            <Pressable key={b.id} onPress={() => setEditing({ category: b.category, amount: b.amount })} style={{ gap: 6, padding: 8, borderRadius: Math.min(c.radius, 10), backgroundColor: focus === b.id ? `${c.primary}26` : 'transparent' }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T bold>{trName(b.category)}</T>
                <T size={12} muted>{rupiah(used)} / {rupiah(b.amount)}</T>
              </Row>
              <Progress ratio={ratio} color={ratio > 1 ? c.red : ratio >= 0.8 ? c.amber : c.primary} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                {ratio > 1 && <TradeDown size={15} color={c.red} strokeWidth={2} />}
                <T size={12} color={ratio > 1 ? c.red : c.muted}>{ratio > 1 ? tr('Lewat {0}', rupiah(used - b.amount)) : tr('Sisa {0}', rupiah(b.amount - used))}</T>
              </View>
            </Pressable>
          );
        })}
        {!data?.budgets.length && <Empty text={tr('Belum ada budget. Atur batas per kategori supaya dapat peringatan.')} />}
      </Card>
      <Button label={tr('Tambah budget')} onPress={() => setEditing({ category: 'Makanan', amount: 0 })} />

      <Sheet visible={!!editing} title={tr('Budget kategori')} onClose={() => setEditing(null)}>
        {editing && (
          <>
            <CategoryPicker options={categories} value={editing.category} onChange={(category) => setEditing({ category, amount: data?.budgets.find((b) => b.category === category)?.amount ?? editing.amount })} custom={editing.custom} onCustom={(custom) => setEditing({ ...editing, custom })} />
            <MoneyInput label={tr('Batas per bulan (Rp)')} value={editing.amount} onChange={(amount) => setEditing({ ...editing, amount })} />
            <Button label={tr('Simpan')} disabled={editing.amount <= 0} onPress={async () => {
              const category = resolveCategory(editing.category, editing.custom ?? '', categories);
              const id = `budget-${category}`;
              const before = data?.budgets.find((b) => b.id === id);
              await saveRow('budgets', { id, category, amount: editing.amount });
              toast.saved(tr('Budget {0} berhasil tersimpan.', category), () =>
                before ? saveRow('budgets', { id, category: before.category, amount: before.amount }) : removeRow('budgets', id),
              );
              done();
            }} />
            {existing && <Button label={tr('Hapus budget')} variant="danger" onPress={() => confirm(tr('Hapus budget?'), tr('Batas bulanan {0} akan dihapus.', existing.category), async () => { await removeRow('budgets', existing.id); toast.deleted(tr('Budget {0} berhasil dihapus.', trName(existing.category)), () => saveRow('budgets', { ...existing })); done(); })} />}
          </>
        )}
      </Sheet>
    </Screen>
  );
}
