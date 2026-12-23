import React, { useState, useCallback, useMemo } from 'react';
import { View, StyleSheet, FlatList, KeyboardAvoidingView, Platform, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, useFocusEffect } from 'expo-router';
import { TransactionForm } from '../../src/modules/finance/TransactionForm';
import { SegmentedControl } from '../../src/modules/shared/SegmentedControl';
import { useThemeColors, COLORS } from '../../src/constants/theme';
import { ScreenGradient } from '../../src/modules/shared/ScreenGradient';
import { getTransactionsByUser } from '../../src/services/localDb';
import { Transaction } from '../../src/types';
import { TrendingUp, TrendingDown } from 'lucide-react-native';

const TransactionRow = React.memo(({ t }: { t: Transaction }) => {
  const colors = useThemeColors();
  const isDark = true;
  const styles = rowStyles;
  const isIncome = t.type === 'income';
  const Icon = isIncome ? TrendingUp : TrendingDown;
  const color = isIncome ? colors.GREEN : colors.RED;

  return (
    <View
      style={[
        styles.itemCard,
        {
          backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
          borderColor: isDark ? '#2C2C2E' : '#E5E5EA',
        }
      ]}
    >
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
  );
});

export default function TransactionScreen() {
  const styles = rowStyles;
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

  const filteredTransactions = useMemo(() => {
    const limit = new Date();
    limit.setDate(limit.getDate() - (timeFilter === '1 Minggu' ? 7 : 30));
    return transactions.filter(item => new Date(item.date) >= limit);
  }, [transactions, timeFilter]);

  return (
    <ScreenGradient style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      
      {/* Custom Header with Safe Area */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 16 }]}>
        <Text style={styles.headerTitle}>Transaksi</Text>
      </View>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <FlatList
          data={filteredTransactions}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <TransactionRow t={item} />}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={5}
          ListHeaderComponent={
            <>
              <TransactionForm onSuccess={fetchTransactions} />

              <View style={styles.historySection}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Riwayat Transaksi</Text>
                  <View style={{ width: 160 }}>
                    <SegmentedControl
                      options={['1 Minggu', '1 Bulan']}
                      selectedValue={timeFilter}
                      onValueChange={setTimeFilter}
                    />
                  </View>
                </View>
              </View>
            </>
          }
          ListEmptyComponent={<Text style={styles.emptyText}>Tidak ada transaksi dalam periode ini</Text>}
        />
      </KeyboardAvoidingView>
    </ScreenGradient>
  );
}

const getStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.TEXT_PRIMARY,
  },
  scroll: { padding: 16, paddingBottom: 120 },
  historySection: { marginTop: 24 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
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
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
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
  itemDetails: {
    flex: 1,
  },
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
    fontWeight: '700',
  },
});

const rowStyles = getStyles(COLORS);
