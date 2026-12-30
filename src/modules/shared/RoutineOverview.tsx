import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../../constants/theme';
import { monthlyRecurring } from '../../lib/finance';
import { rupiah } from '../../lib/format';
import { tr } from '../../lib/i18n';
import type { Recurring } from '../../types';
import { Card, Row, T } from '../ui';
import { ArrowDownLeft, ArrowUpRight } from '../ui/icons';

/** Total semua jadwal rutin dalam sebulan. */
export function RoutineOverview({ list }: { list: Recurring[] }) {
  const c = useTheme();
  const m = monthlyRecurring(list);
  const rest = m.income - m.expense - m.moved;
  const line = (label: string, value: number, color = c.text) => (
    <Row style={{ justifyContent: 'space-between' }}>
      <T muted size={13} style={{ flex: 1 }}>{label}</T>
      <T bold size={13} color={color}>{rupiah(value)}</T>
    </Row>
  );

  return (
    <Card>
      <T bold>{tr('Ringkasan per bulan')}</T>
      <Row style={{ gap: 12 }}>
        {[
          { label: tr('Pemasukan'), value: m.income, icon: ArrowDownLeft, color: c.green },
          { label: tr('Pengeluaran'), value: m.expense, icon: ArrowUpRight, color: c.red },
        ].map(({ label, value, icon: Icon, color }) => (
          <View key={label} style={{ flex: 1, gap: 2 }}>
            <Row style={{ gap: 4 }}>
              <Icon size={14} color={color} />
              <T size={12} muted>{label}</T>
            </Row>
            <T bold size={17} color={color} numberOfLines={1}>{rupiah(value)}</T>
          </View>
        ))}
      </Row>
      {m.moved > 0 && line(tr('Dipindah ke dompet lain'), m.moved)}
      {line(tr('Sisa setelah jadwal rutin'), rest, rest < 0 ? c.red : c.text)}
      {line(tr('Tagihan belum dibayar bulan ini'), m.due, m.due ? c.amber : c.text)}
    </Card>
  );
}
