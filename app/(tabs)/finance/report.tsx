import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { ChevronLeft, ChevronRight } from '../../../src/modules/ui/icons';
import { Amount, Card, Columns, Dither, Empty, Grow, Progress, Row, Screen, T } from '../../../src/modules/ui';
import { useTheme } from '../../../src/constants/theme';
import { useFinance } from '../../../src/services/financeData';
import { monthKey, monthSummary, shiftMonth } from '../../../src/lib/finance';
import { MONTHS, rupiah } from '../../../src/lib/format';
import { useLayout } from '../../../src/lib/layout';
import { tr, trName } from '../../../src/lib/i18n';

export default function Report() {
  const c = useTheme();
  const { data } = useFinance();
  const { columns } = useLayout();
  const [offset, setOffset] = useState(0);
  const month = shiftMonth(new Date(), offset);
  const txs = data?.txs ?? [];
  const s = monthSummary(txs, monthKey(month));
  const cats = Object.entries(s.byCategory).sort((a, b) => b[1] - a[1]);
  const trend = [-5, -4, -3, -2, -1, 0].map((n) => {
    const d = shiftMonth(month, n);
    return { label: tr(MONTHS[d.getMonth()]!).slice(0, 3), value: monthSummary(txs, monthKey(d)).expense };
  });
  const max = Math.max(1, ...trend.map((t) => t.value));

  return (
    <Screen title={tr('Laporan')} wide>
      <Row style={{ justifyContent: columns ? 'flex-start' : 'space-between' }}>
        <Pressable accessibilityLabel={tr('Bulan sebelumnya')} hitSlop={12} onPress={() => setOffset(offset - 1)}>
          <ChevronLeft color={c.text} />
        </Pressable>
        <T bold size={16}>{tr(MONTHS[month.getMonth()]!)} {month.getFullYear()}</T>
        <Pressable accessibilityLabel={tr('Bulan berikutnya')} hitSlop={12} disabled={offset === 0} onPress={() => setOffset(offset + 1)}>
          <ChevronRight color={offset === 0 ? c.border : c.text} />
        </Pressable>
      </Row>

      <Columns
        left={<>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><T muted>{tr('Pemasukan')}</T><Amount value={s.income} up /></Row>
        <Row style={{ justifyContent: 'space-between' }}><T muted>{tr('Pengeluaran')}</T><Amount value={s.expense} up={false} /></Row>
        <Row style={{ justifyContent: 'space-between' }}><T muted>{tr('Selisih')}</T><T bold>{rupiah(s.income - s.expense)}</T></Row>
      </Card>

      <Card>
        <T bold>{tr('Pengeluaran per kategori')}</T>
        {cats.map(([name, value]) => (
          <View key={name} style={{ gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T size={13}>{trName(name)} <T size={12} muted>{Math.round((value / s.expense) * 100)}%</T></T>
              <T size={13}>{rupiah(value)}</T>
            </Row>
            <Progress ratio={value / cats[0]![1]} />
          </View>
        ))}
        {cats.length === 0 && <Empty text={tr('Belum ada pengeluaran di bulan ini.')} />}
      </Card>
        </>}
        right={
      <Card>
        <T bold>{tr('Pengeluaran 6 bulan')}</T>
        <Row style={{ alignItems: 'flex-end', height: 150, gap: 8 }}>
          {trend.map((t, i) => (
            <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <T size={10} muted numberOfLines={1}>{t.value ? (t.value >= 1e6 ? tr('{0}jt', (t.value / 1e6).toFixed(1)) : tr('{0}rb', Math.round(t.value / 1e3))) : ''}</T>
              <Grow key={`${offset}-${t.value}`} axis="y" delay={150 + i * 50} style={{ width: '70%', height: Math.max(2, (t.value / max) * 110), borderRadius: Math.min(8, c.control), overflow: 'hidden', backgroundColor: i === 5 ? c.primary : c.print ? c.card : c.dark ? c.border : `${c.primary}40` }}>
                {c.print && i !== 5 && <Dither />}
              </Grow>
              <T size={11} muted>{t.label}</T>
            </View>
          ))}
        </Row>
      </Card>
        }
      />
    </Screen>
  );
}
