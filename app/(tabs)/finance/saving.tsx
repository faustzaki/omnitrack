import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useTheme } from '../../../src/constants/theme';
import { View } from 'react-native';
import { Button, Card, Chips, DateField, Empty, Grid, Input, MoneyInput, Progress, Row, Screen, Sheet, T } from '../../../src/modules/ui';
import { useFinance } from '../../../src/services/financeData';
import { deleteSavingGoal, deleteSavingRecord, insertSavingGoal, insertSavingRecord, saveRow } from '../../../src/services/localDb';
import { flushToSupabase } from '../../../src/services/syncQueue';
import { notifySavingGoalCreated, syncSavingReminders } from '../../../src/services/notificationService';
import { localDate, newId, rupiah } from '../../../src/lib/format';
import { confirm } from '../../../src/lib/confirm';
import { toast } from '../../../src/lib/toast';
import { tr, trName } from '../../../src/lib/i18n';
import type { SavingGoal } from '../../../src/types';

type Freq = 'Harian' | 'Mingguan' | 'Bulanan' | 'Tidak Ada';

export default function Saving() {
  const { data, reload } = useFinance();
  const c = useTheme();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const [goal, setGoal] = useState<{ title: string; target: number; date: string; frequency: Freq } | null>(null);
  const [deposit, setDeposit] = useState<{ id: string; amount: number } | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);

  const done = async () => {
    setGoal(null);
    setDeposit(null);
    await reload();
    syncSavingReminders();
    flushToSupabase();
  };

  const createGoal = async () => {
    if (!goal) return;
    const id = newId();
    await insertSavingGoal({ id, user_id: 'default-user', title: goal.title.trim(), target_amount: goal.target, source: 'Cash', target_date: goal.date || null, frequency: goal.frequency === 'Tidak Ada' ? null : goal.frequency });
    notifySavingGoalCreated(goal.title.trim(), goal.frequency);
    toast.saved(tr('Target tabungan berhasil tersimpan.'), async () => { await deleteSavingGoal(id); await syncSavingReminders(); });
    done();
  };

  const removeGoal = (g: SavingGoal & { current_amount: number }) =>
    confirm(tr('Hapus tabungan?'), tr('Dana yang sudah disisihkan kembali ke saldo.'), async () => {
      const { current_amount, ...row } = g;
      const records = data?.records.filter((r) => r.saving_goal_id === g.id) ?? [];
      await deleteSavingGoal(g.id);
      toast.deleted(tr('Tabungan {0} berhasil dihapus.', g.title), async () => {
        await saveRow('saving_goals', { ...row });
        for (const r of records) await saveRow('saving_records', { ...r });
        await syncSavingReminders();
      });
      done();
    });

  const addDeposit = async () => {
    const target = data?.goals.find((g) => g.id === deposit?.id);
    if (!deposit || !target || !data) return;
    if (deposit.amount > data.balance) return toast.error(tr('Saldo tidak cukup.'));
    const remaining = target.target_amount - target.current_amount;
    if (deposit.amount > remaining) return toast.error(tr('Melebihi sisa target ({0}).', rupiah(remaining)));
    const id = newId();
    await insertSavingRecord({ id, user_id: 'default-user', saving_goal_id: deposit.id, amount: deposit.amount, date: localDate() });
    toast.saved(tr('Setoran berhasil tersimpan.'), () => deleteSavingRecord(id));
    done();
  };

  return (
    <Screen title={tr('Tabungan')} back wide>
      <Grid>
      {data?.goals.map((g) => {
        const records = data.records.filter((r) => r.saving_goal_id === g.id);
        return (
          <Card key={g.id} style={focus === g.id ? { borderColor: c.primary, borderWidth: 2 } : undefined}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T bold style={{ flex: 1 }}>{g.title}</T>
              <T size={12} muted>{Math.round((g.current_amount / g.target_amount) * 100)}%</T>
            </Row>
            <Progress ratio={g.current_amount / g.target_amount} />
            <T size={12} muted>
              {rupiah(g.current_amount)} {tr('dari')} {rupiah(g.target_amount)}
              {g.target_date ? tr(' · target {0}', g.target_date) : ''}
              {g.frequency ? ` · ${trName(g.frequency)}` : ''}
            </T>
            <Row>
              <Button label={tr('Setor')} style={{ flex: 1 }} disabled={g.current_amount >= g.target_amount} onPress={() => setDeposit({ id: g.id, amount: 0 })} />
              <Button label={tr('Riwayat')} variant="outline" onPress={() => setHistoryId(historyId === g.id ? null : g.id)} />
              <Button label={tr('Hapus')} variant="danger" onPress={() => removeGoal(g)} />
            </Row>
            {historyId === g.id && (
              <View style={{ gap: 4 }}>
                {records.map((r) => (
                  <Row key={r.id} style={{ justifyContent: 'space-between' }}>
                    <T size={12} muted>{r.date}</T>
                    <T size={12}>{rupiah(r.amount)}</T>
                  </Row>
                ))}
                {records.length === 0 && <T size={12} muted>{tr('Belum ada setoran.')}</T>}
              </View>
            )}
          </Card>
        );
      })}
      </Grid>
      {!data?.goals.length && <Card><Empty text={tr('Belum ada target tabungan.')} /></Card>}
      <Button label={tr('Buat target')} variant="outline" onPress={() => setGoal({ title: '', target: 0, date: '', frequency: 'Mingguan' })} />

      <Sheet visible={!!goal} title={tr('Target tabungan')} onClose={() => setGoal(null)}>
        {goal && (
          <>
            <Input label={tr('Nama')} value={goal.title} onChangeText={(title) => setGoal({ ...goal, title })} maxLength={40} />
            <MoneyInput label={tr('Target (Rp)')} value={goal.target} onChange={(target) => setGoal({ ...goal, target })} />
            <DateField label={tr('Tanggal target (opsional)')} value={goal.date} onChange={(date) => setGoal({ ...goal, date })} />
            <T size={12} muted>{tr('Pengingat')}</T>
            <Chips<Freq> options={(['Harian', 'Mingguan', 'Bulanan', 'Tidak Ada'] as const).map((v) => ({ value: v, label: trName(v) }))} value={goal.frequency} onChange={(frequency) => setGoal({ ...goal, frequency })} />
            <Button label={tr('Simpan')} disabled={!goal.title.trim() || goal.target <= 0} onPress={createGoal} />
          </>
        )}
      </Sheet>

      <Sheet visible={!!deposit} title={tr('Setor tabungan')} onClose={() => setDeposit(null)}>
        {deposit && (
          <>
            <MoneyInput label={tr('Nominal (Rp)')} value={deposit.amount} onChange={(amount) => setDeposit({ ...deposit, amount })} />
            <Button label={tr('Setor')} disabled={deposit.amount <= 0} onPress={addDeposit} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
