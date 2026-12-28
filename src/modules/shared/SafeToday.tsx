import React, { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../../constants/theme';
import { parseDate, rupiah } from '../../lib/format';
import { safeToSpend } from '../../lib/finance';
import { english, tr } from '../../lib/i18n';
import { usePrivacy } from '../../lib/privacy';
import type { Finance } from '../../services/financeData';
import { useSettingsStore } from '../../stores/settingsStore';
import { Press, Progress, Row, Sheet, T } from '../ui';
import { ChevronRight } from '../ui/icons';

/** Jatah belanja hari ini di kartu saldo. Diketuk untuk melihat hitungannya. */
export function SafeToday({ data }: { data: Finance }) {
  const c = useTheme();
  const { total } = usePrivacy();
  const dailyTarget = useSettingsStore((s) => s.dailyTarget);
  const [open, setOpen] = useState(false);
  const s = safeToSpend(data);
  const over = s.left < 0;
  const day = parseDate(s.until).toLocaleDateString(english() ? 'en-US' : 'id-ID', { day: 'numeric', month: 'long' });

  const line = (label: string, value: string, strong?: boolean) => (
    <Row key={label} style={{ justifyContent: 'space-between' }}>
      <T muted={!strong} bold={strong} size={13} style={{ flex: 1 }}>{label}</T>
      <T bold={strong} size={strong ? 16 : 13}>{value}</T>
    </Row>
  );

  return (
    <>
      <Press accessibilityLabel={tr('Aman dibelanjakan hari ini {0}', rupiah(s.left))} onPress={() => setOpen(true)} style={{ gap: 6 }}>
        <Row style={{ gap: 4 }}>
          <T size={12} color={c.onHero} style={{ flex: 1 }}>{over ? tr('Lewat dari jatah hari ini') : tr('Aman dibelanjakan hari ini')}</T>
          <T bold size={16} color={c.onHero}>{rupiah(Math.abs(s.left))}</T>
          <ChevronRight size={16} color={c.onHero} />
        </Row>
        <Progress ratio={s.perDay > 0 ? s.spentToday / s.perDay : s.spentToday > 0 ? 1 : 0} color={c.onHero} track={`${c.onHero}2B`} />
      </Press>

      <Sheet visible={open} title={tr('Aman dibelanjakan')} onClose={() => setOpen(false)}>
        <T muted size={13}>{s.untilIncome ? tr('Uangmu dibagi rata sampai {0}, sehari sebelum pemasukan rutin berikutnya.', day) : tr('Uangmu dibagi rata sampai {0}, akhir bulan ini.', day)}</T>
        <View style={{ gap: 8 }}>
          {line(tr('Uang di awal hari'), total(s.money))}
          {line(tr('Tagihan rutin sampai {0}', day), rupiah(-s.bills))}
          {line(tr('Sisihan target tabungan'), rupiah(-s.savings))}
          {line(tr('Dibagi {0} hari', s.days), rupiah(s.perDay))}
          {line(tr('Sudah dibelanjakan hari ini'), rupiah(-s.spentToday))}
          <View style={{ height: 1, backgroundColor: c.border }} />
          {line(over ? tr('Lewat') : tr('Sisa hari ini'), rupiah(Math.abs(s.left)), true)}
        </View>
        {s.invested > 0 && <T muted size={12}>{tr('Dompet investasi ({0}) tidak ikut dihitung.', total(s.invested))}</T>}
        {s.perDay === 0 && s.money > 0 && <T size={13} color={c.amber}>{tr('Uangmu belum cukup untuk tagihan dan target tabungan sampai {0}.', day)}</T>}
        {dailyTarget > 0 && <T muted size={12}>{tr('Batas harian yang kamu atur: {0}.', rupiah(dailyTarget))}</T>}
        <T muted size={12}>{tr('Tambahkan gaji dan tagihan di menu Rutin supaya hitungannya makin tepat.')}</T>
      </Sheet>
    </>
  );
}
