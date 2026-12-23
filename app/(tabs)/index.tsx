import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { Camera, PiggyBank, Repeat, Settings, Target, Wallet as WalletIcon, Sparkles } from 'lucide-react-native';
import { Button, Card, Columns, Empty, Progress, Row, Screen, T } from '../../src/modules/ui';
import { useTheme } from '../../src/constants/theme';
import { useFinance } from '../../src/services/financeData';
import { buildInsights, monthKey, monthSummary } from '../../src/lib/finance';
import { localDate, rupiah } from '../../src/lib/format';
import { useSettingsStore } from '../../src/stores/settingsStore';
import { loadAdvice } from '../../src/services/adviceCache';
import { useLayout } from '../../src/lib/layout';

export default function Dashboard() {
  const c = useTheme();
  const router = useRouter();
  const { desktop } = useLayout();
  const { data } = useFinance();
  const { userName, dailyTarget, autoAdvice } = useSettingsStore();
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
      const list = await loadAdvice(net.isConnected !== false);
      if (alive) setAdvice(list);
    });
    return () => {
      alive = false;
    };
  }, [autoAdvice, hasData]);

  if (!data) return <Screen title="OmniTrack">{null}</Screen>;

  const now = new Date();
  const month = monthSummary(data.txs, monthKey(now));
  const today = localDate(now);
  const spentToday = data.txs.filter((t) => t.type === 'expense' && t.date === today).reduce((s, t) => s + t.amount, 0);
  const insights = buildInsights({ txs: data.txs, budgets: data.budgets, recurring: data.recurring, balance: data.balance, dailyLimit: dailyTarget, now });
  const levelColor = { danger: c.red, warn: c.amber, info: c.primary, good: c.green };

  const menu = [
    { label: 'Dompet', icon: WalletIcon, path: '/finance/wallets' },
    { label: 'Budget', icon: Target, path: '/finance/budget' },
    { label: 'Tabungan', icon: PiggyBank, path: '/finance/saving' },
    { label: 'Rutin', icon: Repeat, path: '/finance/recurring' },
  ];

  return (
    <Screen
      wide
      title={userName ? `Halo, ${userName}` : desktop ? 'Beranda' : 'OmniTrack'}
      right={
        desktop ? undefined : (
          <Pressable accessibilityLabel="Pengaturan" hitSlop={12} onPress={() => router.navigate('/settings')}>
            <Settings color={c.text} size={22} />
          </Pressable>
        )
      }
    >
      <Columns
        left={<>
      <Card>
        <T muted size={13}>Saldo total</T>
        <T size={32} bold>{rupiah(data.balance)}</T>
        <Row>
          <View style={{ flex: 1 }}>
            <T muted size={12}>Masuk bulan ini</T>
            <T bold color={c.green}>{rupiah(month.income)}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T muted size={12}>Keluar bulan ini</T>
            <T bold color={c.red}>{rupiah(month.expense)}</T>
          </View>
        </Row>
        {dailyTarget > 0 && (
          <View style={{ gap: 6 }}>
            <T muted size={12}>Hari ini {rupiah(spentToday)} dari batas {rupiah(dailyTarget)}</T>
            <Progress ratio={spentToday / dailyTarget} color={spentToday > dailyTarget ? c.red : c.primary} />
          </View>
        )}
      </Card>

      <Row>
        <Button label="Scan struk" icon={<Camera size={18} color={c.onPrimary} />} style={{ flex: 1 }} onPress={() => router.navigate({ pathname: '/finance/transaction', params: { scan: String(Date.now()) } })} />
        <Button label="Catat manual" variant="outline" style={{ flex: 1 }} onPress={() => router.navigate('/finance/transaction')} />
      </Row>

      {!desktop && <Row>
        {menu.map(({ label, icon: Icon, path }) => (
          <Pressable key={path} onPress={() => router.navigate(path as never)} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 12, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
            <Icon size={20} color={c.primary} />
            <T size={12}>{label}</T>
          </Pressable>
        ))}
      </Row>}
        </>}
        right={<>
      {(insights.length > 0 || advice.length > 0) && (
        <Card>
          <Row>
            <Sparkles size={18} color={c.primary} />
            <T bold>Insight untukmu</T>
          </Row>
          {insights.slice(0, 4).map((i) => (
            <View key={i.id} style={{ borderLeftWidth: 3, borderColor: levelColor[i.level], paddingLeft: 10 }}>
              <T bold size={13}>{i.title}</T>
              <T muted size={13}>{i.body}</T>
            </View>
          ))}
          {advice.map((a, i) => (
            <T key={i} size={13}>• {a}</T>
          ))}
        </Card>
      )}

      <Card>
        <Row>
          <T bold style={{ flex: 1 }}>Transaksi terbaru</T>
          <Pressable hitSlop={8} onPress={() => router.navigate('/finance/history')}>
            <T size={13} color={c.primary}>Semua</T>
          </Pressable>
        </Row>
        {data.txs.slice(0, 5).map((t) => (
          <Row key={t.id}>
            <View style={{ flex: 1 }}>
              <T numberOfLines={1}>{t.note || t.category}</T>
              <T muted size={12}>{t.category} · {t.date}</T>
            </View>
            <T bold color={t.type === 'income' ? c.green : c.red}>{t.type === 'income' ? '+' : '-'}{rupiah(t.amount)}</T>
          </Row>
        ))}
        {data.txs.length === 0 && <Empty text="Belum ada transaksi. Coba scan struk pertamamu." />}
      </Card>
        </>}
      />
    </Screen>
  );
}
