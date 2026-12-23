import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { ArrowDownLeft, ArrowUpRight, Camera, ChevronRight, Eye, EyeOff, PiggyBank, Repeat, Settings, Target, Wallet as WalletIcon, Idea } from '../../src/modules/ui/icons';
import { Amount, Button, Card, Columns, Empty, Hero, Press, Progress, Row, Screen, Sheet, T } from '../../src/modules/ui';
import { useTheme } from '../../src/constants/theme';
import { useFinance } from '../../src/services/financeData';
import { buildInsights, monthKey, monthSummary } from '../../src/lib/finance';
import { localDate } from '../../src/lib/format';
import { usePrivacy } from '../../src/lib/privacy';
import { useSettingsStore } from '../../src/stores/settingsStore';
import { loadAdvice } from '../../src/services/adviceCache';
import { useCompact, useLayout } from '../../src/lib/layout';
import { NotifBell } from '../../src/modules/shared/NotifBell';
import { tr, trName } from '../../src/lib/i18n';

export default function Dashboard() {
  const c = useTheme();
  const router = useRouter();
  const { desktop } = useLayout();
  const compact = useCompact();
  const [open, setOpen] = useState(false);
  const { data } = useFinance();
  const { language, userName, dailyTarget, autoAdvice, setHideBalance } = useSettingsStore();
  const { hidden, money, mask } = usePrivacy();
  const [advice, setAdvice] = useState<string[]>([]);
  const hasData = !!data && data.txs.length > 0;

  // Saran AI muncul sendiri: maksimal sekali sehari, hanya saat online dan ada data.
  useEffect(() => {
    if (!autoAdvice || !hasData) {
      setAdvice([]);
      return;
    }
    let alive = true;
    NetInfo.fetch().then(async (net) => {
      const list = await loadAdvice(net.isConnected !== false, language);
      if (alive) setAdvice(list);
    });
    return () => {
      alive = false;
    };
  }, [autoAdvice, hasData, language]);

  if (!data) return <Screen logo title="OmniTrack">{null}</Screen>;

  const now = new Date();
  const month = monthSummary(data.txs, monthKey(now));
  const today = localDate(now);
  const spentToday = data.txs.filter((t) => t.type === 'expense' && t.date === today).reduce((s, t) => s + t.amount, 0);
  const insights = buildInsights({ txs: data.txs, budgets: data.budgets, recurring: data.recurring, balance: data.balance, dailyLimit: dailyTarget, now });
  const levelColor = { danger: c.red, warn: c.amber, info: c.primary, good: c.green };

  const menu = [
    { label: tr('Dompet'), icon: WalletIcon, path: '/finance/wallets' },
    { label: tr('Budget'), icon: Target, path: '/finance/budget' },
    { label: tr('Tabungan'), icon: PiggyBank, path: '/finance/saving' },
    { label: tr('Rutin'), icon: Repeat, path: '/finance/recurring' },
  ];

  const balance = (
    <View>
      <Row style={{ justifyContent: 'space-between' }}>
        <T size={13} color={c.onHero}>{tr('Saldo total')}</T>
        <Press accessibilityLabel={hidden ? tr('Tampilkan saldo') : tr('Sembunyikan saldo')} hitSlop={12} onPress={() => setHideBalance(!hidden)}>
          {hidden ? <EyeOff size={20} color={c.onHero} /> : <Eye size={20} color={c.onHero} />}
        </Press>
      </Row>
      <T size={40} display color={c.onHero} numberOfLines={1}>{money(data.balance)}</T>
    </View>
  );
  const top = insights[0];
  const more = insights.length + advice.length;
  const insightRow = (i: (typeof insights)[number]) => (
    <View key={i.id} style={{ borderLeftWidth: 3, borderColor: levelColor[i.level], paddingLeft: 10 }}>
      <T bold size={13}>{i.title}</T>
      <T muted size={13}>{mask(i.body)}</T>
    </View>
  );

  if (compact) {
    return (
      <Screen logo maxWidth={480} title={userName ? tr('Halo, {0}', userName) : 'OmniTrack'} right={<NotifBell />}>
        <Hero>
          {balance}
          <Row style={{ gap: 18 }}>
            {[
              { label: tr('Masuk bulan ini'), value: month.income, icon: ArrowDownLeft },
              { label: tr('Keluar bulan ini'), value: month.expense, icon: ArrowUpRight },
            ].map(({ label, value, icon: Icon }) => (
              <View key={label} accessible accessibilityLabel={`${label} ${money(value)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon size={15} color={c.onHero} />
                <T bold color={c.onHero}>{money(value)}</T>
              </View>
            ))}
          </Row>
          {dailyTarget > 0 && (
            <View style={{ gap: 6 }}>
              <Progress ratio={spentToday / dailyTarget} color={c.onHero} track={`${c.onHero}2B`} />
              <T size={12} color={c.onHero}>
                {spentToday > dailyTarget
                  ? tr('Lewat {0} dari batas harian', money(spentToday - dailyTarget))
                  : tr('Sisa hari ini {0}', money(dailyTarget - spentToday))}
              </T>
            </View>
          )}
        </Hero>

        {more > 0 && (
          <Press accessibilityLabel={tr('Lihat insight')} onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: c.radius, backgroundColor: c.card, borderWidth: c.borderWidth, borderColor: c.border, boxShadow: c.shadow }}>
            <Idea size={18} color={top ? levelColor[top.level] : c.primary} />
            <T bold size={13} numberOfLines={1} style={{ flex: 1 }}>{top?.title ?? tr('Saran untukmu')}</T>
            {more > 1 && <T muted size={12}>+{more - 1}</T>}
            <ChevronRight size={18} color={c.muted} />
          </Press>
        )}

        <Card>
          <Row>
            <T bold style={{ flex: 1 }}>{tr('Terbaru')}</T>
            <Press hitSlop={8} onPress={() => router.navigate('/finance/history')}>
              <T size={13} bold color={c.primary}>{tr('Semua')}</T>
            </Press>
          </Row>
          {data.txs.slice(0, 4).map((t) => (
            <Row key={t.id}>
              <View style={{ flex: 1 }}>
                <T numberOfLines={1}>{t.note || trName(t.category)}</T>
                <T muted size={12}>{t.date}</T>
              </View>
              <Amount value={t.amount} up={t.type === 'income'} sign />
            </Row>
          ))}
          {data.txs.length === 0 && <Empty text={tr('Belum ada transaksi. Ketuk + untuk mencatat.')} />}
        </Card>

        <Sheet visible={open} title={tr('Insight')} onClose={() => setOpen(false)}>
          {insights.slice(0, 4).map(insightRow)}
          {advice.map((a, i) => (
            <T key={i} size={13}>• {mask(a)}</T>
          ))}
        </Sheet>
      </Screen>
    );
  }

  return (
    <Screen
      wide
      title={userName ? tr('Halo, {0}', userName) : desktop ? tr('Beranda') : 'OmniTrack'}
      logo={!desktop}
      right={
        <Row style={{ gap: 14 }}>
          <NotifBell />
          {!desktop && (
            <Press accessibilityLabel={tr('Pengaturan')} hitSlop={10} onPress={() => router.navigate('/settings')}>
              <Settings color={c.text} size={22} />
            </Press>
          )}
        </Row>
      }
    >
      <Columns
        left={<>
      <Hero>
        {balance}
        <Row>
          {[
            { label: tr('Masuk bulan ini'), value: month.income, icon: ArrowDownLeft },
            { label: tr('Keluar bulan ini'), value: month.expense, icon: ArrowUpRight },
          ].map(({ label, value, icon: Icon }) => (
            <View key={label} style={{ flex: 1 }}>
              <Row style={{ gap: 4 }}>
                <Icon size={14} color={c.onHero} />
                <T size={12} color={c.onHero}>{label}</T>
              </Row>
              <T bold size={16} color={c.onHero}>{money(value)}</T>
            </View>
          ))}
        </Row>
        {dailyTarget > 0 && (
          <View style={{ gap: 6 }}>
            <T size={12} color={c.onHero}>
              {spentToday > dailyTarget
                ? tr('Lewat {0} dari batas harian {1}', money(spentToday - dailyTarget), money(dailyTarget))
                : tr('Hari ini {0} dari batas {1}', money(spentToday), money(dailyTarget))}
            </T>
            <Progress ratio={spentToday / dailyTarget} color={c.onHero} track={`${c.onHero}2B`} />
          </View>
        )}
      </Hero>

      <Row>
        <Button label={tr('Scan struk')} icon={<Camera size={18} color={c.onPrimary} />} style={{ flex: 1 }} onPress={() => router.navigate({ pathname: '/finance/transaction', params: { scan: String(Date.now()) } })} />
        <Button label={tr('Catat manual')} variant="outline" style={{ flex: 1 }} onPress={() => router.navigate('/finance/transaction')} />
      </Row>

      {!desktop && <Row>
        {menu.map(({ label, icon: Icon, path }) => (
          <Press key={path} onPress={() => router.navigate(path as never)} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: c.radius, backgroundColor: c.card, borderWidth: c.borderWidth, borderColor: c.border, boxShadow: c.shadow }}>
            <Icon size={20} color={c.primary} />
            <T size={12}>{label}</T>
          </Press>
        ))}
      </Row>}
        </>}
        right={<>
      {(insights.length > 0 || advice.length > 0) && (
        <Card>
          <Row>
            <Idea size={18} color={c.primary} />
            <T bold>{tr('Insight untukmu')}</T>
          </Row>
          {insights.slice(0, 4).map((i) => (
            <View key={i.id} style={{ borderLeftWidth: 3, borderColor: levelColor[i.level], paddingLeft: 10 }}>
              <T bold size={13}>{i.title}</T>
              <T muted size={13}>{mask(i.body)}</T>
            </View>
          ))}
          {advice.map((a, i) => (
            <T key={i} size={13}>• {mask(a)}</T>
          ))}
        </Card>
      )}

      <Card>
        <Row>
          <T bold style={{ flex: 1 }}>{tr('Transaksi terbaru')}</T>
          <Press hitSlop={8} onPress={() => router.navigate('/finance/history')}>
            <T size={13} bold color={c.primary}>{tr('Semua')}</T>
          </Press>
        </Row>
        {data.txs.slice(0, 5).map((t) => (
          <Row key={t.id}>
            <View style={{ flex: 1 }}>
              <T numberOfLines={1}>{t.note || trName(t.category)}</T>
              <T muted size={12}>{trName(t.category)} · {t.date}</T>
            </View>
            <Amount value={t.amount} up={t.type === 'income'} sign />
          </Row>
        ))}
        {data.txs.length === 0 && <Empty text={tr('Belum ada transaksi. Coba scan struk pertamamu.')} />}
      </Card>
        </>}
      />
    </Screen>
  );
}
