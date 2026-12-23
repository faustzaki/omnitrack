// src/modules/finance/CashflowChart.tsx
// 7-day income vs expense, drawn with plain Views. A chart library is overkill for
// fourteen bars and adds a canvas dependency to a screen that already has one.
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, FONTS, FONT_SIZE, RADIUS, SPACING } from '../../constants/theme';
import type { Transaction } from '../../types';

interface CashflowChartProps {
  transactions: Transaction[];
}

const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const rupiah = (n: number) =>
  'Rp ' + n.toLocaleString('id-ID');

export function CashflowChart({ transactions }: CashflowChartProps) {
  const days = React.useMemo(() => {
    const out: { label: string; key: string; income: number; expense: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      out.push({ label: DAY_LABELS[d.getDay()] ?? '', key, income: 0, expense: 0 });
    }
    const byKey = new Map(out.map(d => [d.key, d]));
    transactions.forEach(t => {
      const bucket = byKey.get((t.date || '').slice(0, 10));
      if (!bucket) return;
      if (t.type === 'income') bucket.income += t.amount;
      else if (t.type === 'expense') bucket.expense += t.amount;
    });
    return out;
  }, [transactions]);

  const totalIncome = days.reduce((s, d) => s + d.income, 0);
  const totalExpense = days.reduce((s, d) => s + d.expense, 0);
  const max = Math.max(...days.map(d => Math.max(d.income, d.expense)), 1);
  const isEmpty = totalIncome === 0 && totalExpense === 0;

  if (isEmpty) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Belum ada arus kas</Text>
        <Text style={styles.emptyText}>Catat pemasukan atau pengeluaran — grafik 7 hari muncul di sini.</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: COLORS.GREEN }]} />
          <Text style={styles.legendLabel}>Masuk</Text>
          <Text style={styles.legendValue}>{rupiah(totalIncome)}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: COLORS.RED }]} />
          <Text style={styles.legendLabel}>Keluar</Text>
          <Text style={styles.legendValue}>{rupiah(totalExpense)}</Text>
        </View>
      </View>

      {days.map(d => (
        <View key={d.key} style={styles.row}>
          <Text style={styles.dayLabel}>{d.label}</Text>
          <View style={styles.bars}>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${(d.income / max) * 100}%`, backgroundColor: COLORS.GREEN }]} />
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${(d.expense / max) * 100}%`, backgroundColor: COLORS.RED }]} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.CARD,
    borderWidth: 1,
    borderColor: COLORS.BORDER,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
    paddingBottom: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.BORDER,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: {
    fontFamily: FONTS.body,
    fontSize: FONT_SIZE.xs,
    color: COLORS.TEXT_TERTIARY,
  },
  legendValue: {
    fontFamily: FONTS.displayMedium,
    fontSize: FONT_SIZE.sm,
    color: COLORS.TEXT_PRIMARY,
    fontVariant: ['tabular-nums'],
  },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACING.sm },
  dayLabel: {
    width: 32,
    fontFamily: FONTS.body,
    fontSize: FONT_SIZE.xs,
    color: COLORS.TEXT_TERTIARY,
  },
  bars: { flex: 1, gap: 3 },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(245, 240, 220, 0.06)',
    overflow: 'hidden',
  },
  fill: { height: 6, borderRadius: 3 },
  empty: {
    height: 176,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.BORDER,
    marginVertical: SPACING.sm,
  },
  emptyTitle: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: FONT_SIZE.md,
    color: COLORS.TEXT_PRIMARY,
    marginBottom: 4,
  },
  emptyText: {
    fontFamily: FONTS.body,
    fontSize: FONT_SIZE.xs,
    color: COLORS.TEXT_TERTIARY,
    textAlign: 'center',
  },
});
