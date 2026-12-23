// app/finance/history.tsx
import React, { useState, useCallback, useMemo } from 'react';
import { View, SectionList, Text } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { SegmentedControl } from '../../src/modules/shared/SegmentedControl';
import { getTransactionsByUser, getSavingRecordsByUser, getSavingGoalsByUser } from '../../src/services/localDb';
import { Transaction, SavingRecord } from '../../src/types';
import { Wallet, TrendingUp, TrendingDown, Banknote } from 'lucide-react-native';
import { GlassCard } from '../../src/modules/shared/GlassCard';
import { FadeInView } from '../../src/modules/shared/FadeInView';
import { ScreenGradient } from '../../src/modules/shared/ScreenGradient';

type ActivityItem = 
  | { type: 'transaction', data: Transaction }
  | { type: 'saving', data: SavingRecord & { goal_title: string } };

function pad(num: number) {
  return num < 10 ? `0${num}` : num;
}

function formatRelativeTime(dateString: string) {
  const date = new Date(dateString);
  const now = new Date();
  
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(Math.max(0, diffMs) / 60000);

  if (diffMins < 1) return 'Baru saja';
  if (diffMins < 60) return `${diffMins} menit lalu`;
  
  const isToday = now.getDate() === date.getDate() && now.getMonth() === date.getMonth() && now.getFullYear() === date.getFullYear();
  if (isToday) {
    return `Hari ini, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  const yesterday = new Date(now.getTime() - 86400000);
  const isYesterday = yesterday.getDate() === date.getDate() && yesterday.getMonth() === date.getMonth() && yesterday.getFullYear() === date.getFullYear();
  if (isYesterday) {
    return `Kemarin, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

const ActivityCard = React.memo(({ activity, index = 0 }: { activity: ActivityItem; index?: number }) => {
  const isTransaction = activity.type === 'transaction';
  const isSaving = activity.type === 'saving';
  const isIncome = isTransaction && (activity.data as Transaction).type === 'income';
  const isExpense = isTransaction && (activity.data as Transaction).type === 'expense';
  
  let title = '';
  let amount = 0;
  let color = '#F5F0DC';
  let textColorClass = 'text-primary';
  let Icon = Wallet;
  let bgColor = 'bg-glass';
  let borderColor = 'border-glass-border';

  if (isTransaction) {
    title = (activity.data as Transaction).category || (isIncome ? 'Income' : 'Expense');
    amount = (activity.data as Transaction).amount;
    color = isIncome ? '#D4E84A' : '#CE8A90';
    textColorClass = isIncome ? 'text-accent-green' : 'text-accent-red';
    bgColor = isIncome ? 'bg-accent-green/10' : 'bg-accent-red/10';
    borderColor = isIncome ? 'border-accent-green/30' : 'border-accent-red/30';
    Icon = isIncome ? TrendingUp : TrendingDown;
  } else if (isSaving) {
    title = `Tabungan: ${(activity.data as SavingRecord & { goal_title: string }).goal_title}`;
    amount = (activity.data as SavingRecord).amount;
    color = '#BFA277';
    textColorClass = 'text-accent-amber';
    bgColor = 'bg-accent-amber/10';
    borderColor = 'border-accent-amber/30';
    Icon = Banknote;
  }

  return (
    <FadeInView delay={Math.min(index, 5) * 45}>
      <GlassCard className={`mb-3 p-4 rounded-3xl border ${borderColor}`}>
      <View className="flex-row items-center">
        <View className={`w-10 h-10 rounded-full items-center justify-center mr-3 ${bgColor}`}>
          <Icon color={color} size={18} />
        </View>
        <View className="flex-1">
          <Text className="text-sm font-semibold text-primary">{title}</Text>
          {'note' in activity.data && activity.data.note ? (
            <Text className="text-xs text-muted mt-1 leading-tight">{activity.data.note}</Text>
          ) : null}
          <Text className="text-[11px] text-muted mt-1">
            {formatRelativeTime(activity.data.created_at || activity.data.date)}
          </Text>
        </View>
        <Text className={`text-sm font-bold tracking-tight ${textColorClass}`}>
          {isExpense ? '-' : (isSaving ? '-' : '+')}Rp {amount.toLocaleString('id-ID')}
        </Text>
      </View>
      </GlassCard>
    </FadeInView>
  );
});

export default function HistoryScreen() {
  const [timeFilter, setTimeFilter] = useState('1 Minggu');
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchHistoryData = useCallback(async () => {
    setIsLoading(true);
    try {
      const transactions = await getTransactionsByUser('default-user');
      const fetchedSavingGoals = await getSavingGoalsByUser('default-user');
      const fetchedSavingRecords = await getSavingRecordsByUser('default-user');

      const savingActivityMap = fetchedSavingRecords.map(r => {
        const goal = fetchedSavingGoals.find(g => g.id === r.saving_goal_id);
        return {
          type: 'saving' as const,
          data: { ...r, goal_title: goal ? goal.title : 'Tabungan' }
        };
      });

      const combined: ActivityItem[] = [
        ...transactions.map(t => ({ type: 'transaction' as const, data: t })),
        ...savingActivityMap
      ];

      combined.sort((a, b) => {
        const dateA = a.data.created_at ? new Date(a.data.created_at).getTime() : 0;
        const dateB = b.data.created_at ? new Date(b.data.created_at).getTime() : 0;
        return dateB - dateA;
      });

      setActivities(combined);
    } catch (error) {
      console.error('Failed to fetch history data:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchHistoryData();
    }, [fetchHistoryData])
  );

  const filteredActivities = useMemo(() => {
    return activities.filter(activity => {
      const activityDate = new Date(activity.data.created_at || activity.data.date);
      const now = new Date();
      
      if (timeFilter === '1 Minggu') {
        const limit = new Date();
        limit.setDate(now.getDate() - 7);
        return activityDate >= limit;
      } else {
        const limit = new Date();
        limit.setDate(now.getDate() - 30);
        return activityDate >= limit;
      }
    });
  }, [activities, timeFilter]);

  const groupedActivities = useMemo(() => {
    const groups: { title: string, data: ActivityItem[] }[] = [];
    
    filteredActivities.forEach(activity => {
      const dateStr = activity.data.created_at || activity.data.date;
      const date = new Date(dateStr);
      
      const now = new Date();
      const yesterday = new Date(now.getTime() - 86400000);
      
      let title = '';
      if (date.getDate() === now.getDate() && date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear()) {
        title = 'Hari Ini';
      } else if (date.getDate() === yesterday.getDate() && date.getMonth() === yesterday.getMonth() && date.getFullYear() === yesterday.getFullYear()) {
        title = 'Kemarin';
      } else {
        const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        title = `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
      }
      
      const existingGroup = groups.find(g => g.title === title);
      if (existingGroup) {
        existingGroup.data.push(activity);
      } else {
        groups.push({ title, data: [activity] });
      }
    });
    
    return groups;
  }, [filteredActivities]);

  return (
    <ScreenGradient>
      <Stack.Screen options={{ title: 'Semua Histori', headerShown: true, headerStyle: { backgroundColor: '#050505' }, headerTintColor: '#FFFFFF' }} />
      
      <View className="p-4 border-b border-glass-border items-center bg-background">
        <View className="w-[200px]">
          <SegmentedControl
            options={['1 Minggu', '1 Bulan']}
            selectedValue={timeFilter}
            onValueChange={setTimeFilter}
          />
        </View>
      </View>

      <SectionList
        sections={groupedActivities}
        keyExtractor={(item) => item.data.id}
        renderItem={({ item, index }) => <ActivityCard activity={item} index={index} />}
        renderSectionHeader={({ section: { title } }) => (
          <View className="mt-3 mb-2 px-1">
            <Text className="text-[11px] font-bold text-muted uppercase tracking-widest">{title}</Text>
          </View>
        )}
        contentContainerStyle={{ padding: 16, paddingBottom: 220 }}
        stickySectionHeadersEnabled={false}
        initialNumToRender={12}
        windowSize={5}
        maxToRenderPerBatch={8}
        ListEmptyComponent={
          isLoading ? (
            <Text className="text-center text-muted mt-10 text-sm">Memuat data...</Text>
          ) : (
            <Text className="text-center text-muted mt-10 text-sm">Tidak ada aktivitas dalam periode ini</Text>
          )
        }
      />
    </ScreenGradient>
  );
}

