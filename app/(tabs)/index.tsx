import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { ArrowDownLeft, ArrowUpRight, Camera, ChevronRight, Eye, EyeOff, Heart, PiggyBank, Repeat, Settings, Target, Wallet as WalletIcon, Idea } from '../../src/modules/ui/icons';
import { Amount, Button, Card, Columns, Empty, Hero, Press, Row, Screen, T } from '../../src/modules/ui';
import { useTheme } from '../../src/constants/theme';
import { useFinance } from '../../src/services/financeData';
import { findAnomalies, monthKey, monthSummary, type Insight } from '../../src/lib/finance';
import { localDate, rupiah } from '../../src/lib/format';
import { usePrivacy } from '../../src/lib/privacy';
import { useSettingsStore } from '../../src/stores/settingsStore';
import { loadAdvice } from '../../src/services/adviceCache';
import { useCompact, useLayout } from '../../src/lib/layout';
import { NotifBell } from '../../src/modules/shared/NotifBell';
import { SafeToday } from '../../src/modules/shared/SafeToday';
import { DetectedCard } from '../../src/modules/shared/DetectedCard';
import { AiAdvice } from '../../src/modules/shared/AiAdvice';
import { InsightSheet } from '../../src/modules/shared/InsightSheet';
import { monthFacts } from '../../src/lib/insights';
import { AiMark } from '../../src/modules/ui/Logo';
import { syncWidget } from '../../src/services/widget';
import { tr, trName } from '../../src/lib/i18n';

export default function Dashboard() {
  const c = useTheme();
  const router = useRouter();
  const { desktop } = useLayout();
  const compact = useCompact();
  const [open, setOpen] = useState<string | null>(null); // id insight yang dibuka
  const { data } = useFinance();
  const { language, userName, autoAdvice, setHideBalance } = useSettingsStore();
  const { hidden, total, mask } = usePrivacy();
  const [advice, setAdvice] = useState<Insight[]>([]);
  const hasData = !!data && data.txs.length > 0;

  // Insight AI muncul sendiri: dibuat ulang saat ganti hari atau ada pola baru yang tidak biasa.
  const anomalies = data ? findAnomalies(data.txs) : [];
  const signature = [localDate(), language, ...anomalies.map((a) => a.id)].join('|');
  useEffect(() => {
    if (!autoAdvice || !hasData) {
      setAdvice([]);
      return;
    }
    let alive = true;
    NetInfo.fetch().then(async (net) => {
      const list = await loadAdvice(net.isConnected !== false, signature);
      if (alive) setAdvice(list);
    });
    return () => {
      alive = false;
    };
  }, [autoAdvice, hasData, signature]);

  useEffect(() => {
    if (data) syncWidget(data);
  }, [data, language]);

  if (!data) return <Screen logo title="OmniTrack">{null}</Screen>;

  const now = new Date();
  const month = monthSummary(data.txs, monthKey(now));
  const hide = (text: string) => mask(text, data.balance);
  // Pengamatan lokal hanya dipakai selagi belum ada insight dari AI.
  const facts = monthFacts(data.txs);
  const insights = advice.length ? [] : anomalies.length ? anomalies : facts.slice(0, 2);
  const late = data.recurring.some((r) => r.next_date < localDate());

  const menu = [
    { label: tr('Dompet'), icon: WalletIcon, path: '/finance/wallets' },
    { label: tr('Budget'), icon: Target, path: '/finance/budget' },
    { label: tr('Tabungan'), icon: PiggyBank, path: '/finance/saving' },
    { label: tr('Rutin'), icon: Repeat, path: '/finance/recurring' },
    { label: tr('Wishlist'), icon: Heart, path: '/finance/wishlist' },
  ];

  const balance = (
    <View>
      <Row style={{ justifyContent: 'space-between' }}>
        <T size={13} color={c.onHero}>{tr('Saldo total')}</T>
        <Press accessibilityLabel={hidden ? tr('Tampilkan saldo') : tr('Sembunyikan saldo')} hitSlop={12} onPress={() => setHideBalance(!hidden)}>
          {hidden ? <EyeOff size={20} color={c.onHero} /> : <Eye size={20} color={c.onHero} />}
        </Press>
      </Row>
      <T size={40} display color={c.onHero} numberOfLines={1}>{total(data.balance)}</T>
    </View>
  );
  const top = advice[0] ?? insights[0];
  const more = advice.length || insights.length;
  const insightRow = (i: Insight) => (
    <Press key={i.id} accessibilityLabel={i.title} onPress={() => setOpen(i.id)} style={{ borderLeftWidth: 3, borderColor: c.amber, paddingLeft: 10 }}>
      <T bold size={13}>{i.title}</T>
      <T muted size={13}>{hide(i.body)}</T>
    </Press>
  );
  const insightSheet = (
    <InsightSheet
      focus={open}
      mask={hide}
      onClose={() => setOpen(null)}
      groups={[
        { title: tr('Insight OmniAI'), list: advice, ai: true },
        { title: tr('Yang tidak biasa'), list: anomalies },
        { title: tr('Bulan ini'), list: facts },
      ]}
    />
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
              <View key={label} accessible accessibilityLabel={`${label} ${rupiah(value)}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon size={15} color={c.onHero} />
                <T bold color={c.onHero}>{rupiah(value)}</T>
              </View>
            ))}
          </Row>
          <SafeToday data={data} />
        </Hero>

        <DetectedCard data={data} />

        {top && (
          <Press accessibilityLabel={tr('Lihat insight')} onPress={() => setOpen(top.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: c.radius, backgroundColor: c.card, borderWidth: c.borderWidth, borderColor: c.border, boxShadow: c.shadow }}>
            {advice.length ? <AiMark /> : <Idea size={18} color={c.amber} />}
            <T bold size={13} numberOfLines={1} style={{ flex: 1 }}>{hide(top.title)}</T>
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

        {insightSheet}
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
              <T bold size={16} color={c.onHero}>{rupiah(value)}</T>
            </View>
          ))}
        </Row>
        <SafeToday data={data} />
      </Hero>

      <DetectedCard data={data} />

      <Row>
        <Button label={tr('Scan struk')} icon={<Camera size={18} color={c.onPrimary} />} style={{ flex: 1 }} onPress={() => router.navigate({ pathname: '/finance/transaction', params: { scan: String(Date.now()) } })} />
        <Button label={tr('Catat manual')} variant="outline" style={{ flex: 1 }} onPress={() => router.navigate('/finance/transaction')} />
      </Row>

      {!desktop && <Row style={{ gap: 8 }}>
        {menu.map(({ label, icon: Icon, path }) => (
          <Press key={path} onPress={() => router.navigate(path as never)} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: c.radius, backgroundColor: c.card, borderWidth: c.borderWidth, borderColor: c.border, boxShadow: c.shadow }}>
            <Icon size={20} color={c.primary} />
            {late && path === '/finance/recurring' && <View accessibilityLabel={tr('Ada jadwal yang lewat jatuh tempo')} style={{ position: 'absolute', top: 10, right: 14, width: 9, height: 9, borderRadius: 5, backgroundColor: c.red }} />}
            <T size={12} numberOfLines={1}>{label}</T>
          </Press>
        ))}
      </Row>}
        </>}
        right={<>
      {top && (
        <Card>
          {insights.length > 0 && (
            <Row>
              <Idea size={18} color={c.primary} />
              <T bold>{tr('Insight untukmu')}</T>
            </Row>
          )}
          {insights.map(insightRow)}
          <AiAdvice list={advice} mask={hide} onOpen={setOpen} />
          <Press hitSlop={8} onPress={() => setOpen(top.id)}>
            <T size={13} bold color={c.primary}>{tr('Lihat semua insight')}</T>
          </Press>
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
      {insightSheet}
    </Screen>
  );
}
