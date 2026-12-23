import React, { useState, useCallback } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Text, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, useFocusEffect } from 'expo-router';
import { TransactionForm } from '../../src/modules/finance/TransactionForm';
import { SegmentedControl } from '../../src/modules/shared/SegmentedControl';
import { FadeInView } from '../../src/modules/shared/FadeInView';
import theme, { useThemeColors } from '../../src/constants/theme';
import { ScreenGradient } from '../../src/modules/shared/ScreenGradient';
import { getTransactionsByUser } from '../../src/services/localDb';
import { Transaction } from '../../src/types';
import { TrendingUp, TrendingDown } from 'lucide-react-native';

export default function TransactionScreen() {
  const colors = useThemeColors();
  const styles = getStyles(colors);
  const insets = useSafeAreaInsets();

  const [timeFilter, setTimeFilter] = useState('1 Minggu');
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const fetchTransactions = useCallback(async () => {
    try {
      const data = await getTransactionsByUser('default-user');
      setTransactions(data);
    } catch (error) {
      console.error('Failed to fetch transactions:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchTransactions();
    }, [fetchTransactions])
  );

  const filteredTransactions = transactions.filter(t => {
    const tDate = new Date(t.date);
    const now = new Date();

    if (timeFilter === '1 Minggu') {
      const limit = new Date();
      limit.setDate(now.getDate() - 7);
      return tDate >= limit;
    } else {
      const limit = new Date();
      limit.setDate(now.getDate() - 30);
      return tDate >= limit;
    }
  });

  return (
    <ScreenGradient style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header display bold + label micro faded */}
      <FadeInView>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 16 }]}>
          <Text style={styles.headerTitle}>Transaksi</Text>
          <Text style={styles.headerSub}>Catat masuk & keluar</Text>
        </View>
      </FadeInView>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 220 }]}>
          <FadeInView delay={60}>
            <TransactionForm onSuccess={fetchTransactions} />
          </FadeInView>

          <FadeInView delay={120} style={styles.historySection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Riwayat</Text>
              <View style={{ width: 170 }}>
                <SegmentedControl
                  options={['1 Minggu', '1 Bulan']}
                  selectedValue={timeFilter}
                  onValueChange={setTimeFilter}
                />
              </View>
            </View>

            {filteredTransactions.length === 0 ? (
              <Text style={styles.emptyText}>Tidak ada transaksi dalam periode ini</Text>
            ) : (
              filteredTransactions.slice(0, 20).map((t, i) => {
                const isIncome = t.type === 'income';
                const Icon = isIncome ? TrendingUp : TrendingDown;
                const color = isIncome ? colors.GREEN : colors.RED;

                return (
                  <FadeInView key={t.id} delay={Math.min(i, 6) * 55}>
                    <View style={styles.itemCard}>
                      <View style={styles.itemRow}>
                        <View style={[styles.iconContainer, { backgroundColor: `${color}20` }]}>
                          <Icon color={color} size={18} />
                        </View>
                        <View style={styles.itemDetails}>
                          <Text style={styles.itemTitle}>{t.category}</Text>
                          {t.note ? <Text style={styles.itemNote}>{t.note}</Text> : null}
                          <Text style={styles.itemDate}>{t.date}</Text>
                        </View>
                        <Text style={[styles.itemAmount, { color }]}>
                          {isIncome ? '+' : '-'}Rp {t.amount.toLocaleString('id-ID')}
                        </Text>
                      </View>
                    </View>
                  </FadeInView>
                );
              })
            )}
          </FadeInView>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenGradient>
  );
}

const getStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.BORDER,
  },
  headerTitle: {
    fontSize: 30,
    fontFamily: theme.fonts.displayBold,
    color: colors.TEXT_PRIMARY,
    letterSpacing: -0.5,
  },
  headerSub: {
    fontSize: theme.fontSize.xs,
    color: colors.TEXT_TERTIARY,
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  scroll: { padding: theme.spacing.lg, paddingBottom: 180 },
  historySection: { marginTop: theme.spacing.xl },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  sectionTitle: {
    fontSize: theme.fontSize.lg,
    fontFamily: theme.fonts.displaySemiBold,
    color: colors.TEXT_PRIMARY,
  },
  emptyText: {
    color: colors.TEXT_TERTIARY,
    textAlign: 'center',
    marginTop: 20,
    fontSize: 14,
  },
  itemCard: {
    marginBottom: 10,
    padding: theme.spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: colors.CARD,
    borderColor: colors.BORDER,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  itemDetails: { flex: 1 },
  itemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.TEXT_PRIMARY,
  },
  itemNote: {
    fontSize: 12,
    color: colors.TEXT_TERTIARY,
    marginTop: 2,
  },
  itemDate: {
    fontSize: 11,
    color: colors.TEXT_TERTIARY,
    marginTop: 2,
  },
  itemAmount: {
    fontSize: 14,
    fontFamily: theme.fonts.displaySemiBold,
    fontVariant: ['tabular-nums'],
  },
});
