// app/(tabs)/index.tsx
import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Animated, KeyboardAvoidingView, Platform, Modal } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Plus, CheckCircle2, Circle, TrendingUp, TrendingDown, Wallet, Bike, Trash2, Calendar, Banknote, Settings } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import DateTimePicker from '@react-native-community/datetimepicker';
import Reanimated, { LinearTransition } from 'react-native-reanimated';
import NetInfo from '@react-native-community/netinfo';
import { MotiView, AnimatePresence } from 'moti';
import { MotiPressable } from 'moti/interactions';

import { useSettingsStore } from '../../src/stores/settingsStore';
import { useRouter } from 'expo-router';

import { GlassCard } from '../../src/modules/shared/GlassCard';
import { BudgetAlert } from '../../src/modules/finance/BudgetAlert';
import { WeeklyChart } from '../../src/modules/grab/WeeklyChart';
import { toast } from '../../src/lib/toast';
import { getTransactionTotals, getRecentTransactions, getGrabProfitTotal, getRecentGrabLogs, getGrabLogsSince, getTasksByUser, insertTask, updateTaskStatus, deleteTask, updateTaskExpiresAt, getSavingGoalsByUser, getSavingRecordsByUser, insertSavingRecord, deleteSavingGoal } from '../../src/services/localDb';
import type { Transaction, GrabLog, TaskRow, SavingGoal, SavingRecord } from '../../src/types';
import theme, { useThemeColors } from '../../src/constants/theme';
import { OmniTrackLogo, OmniTrackTypo } from '../../src/modules/shared/BrandAssets';
import { syncSavingReminders, scheduleTaskAlarm, cancelTaskAlarm, notifyTaskCreated } from '../../src/services/notificationService';



type ActivityItem = 
  | { type: 'transaction'; data: Transaction }
  | { type: 'grab'; data: GrabLog }
  | { type: 'saving'; data: SavingRecord & { goal_title: string } };

const pad = (n: number) => n.toString().padStart(2, '0');

const formatRupiah = (val: number | string) => {
  if (!val && val !== 0) return '';
  const numStr = val.toString().replace(/\D/g, '');
  if (!numStr) return '';
  const parsed = parseInt(numStr, 10);
  return parsed.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

function formatRelativeTime(dateString: string) {
  const date = new Date(dateString);
  const now = new Date();
  
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(Math.max(0, diffMs) / 60000);
  const timeStr = `${pad(date.getHours())}:${pad(date.getMinutes())} WIB`; // Assuming WIB or omit WIB and just show time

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

  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${timeStr}`;
}



const Skeleton = ({ width, height, borderRadius = theme.radius.md, style }: any) => {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.6, duration: 800, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3, duration: 800, useNativeDriver: true })
      ])
    ).start();
  }, []);

  return (
    <Animated.View style={[{ width, height, borderRadius, backgroundColor: 'rgba(255,255,255,0.1)', opacity }, style]} />
  );
};

const AnimatedNumber = React.memo(({ value, style }: { value: number, style?: any }) => {
  const [displayValue, setDisplayValue] = useState(0);
  const displayRef = useRef(0);

  useEffect(() => {
    const startValue = displayRef.current;
    if (startValue === value) return;

    let startTimestamp: number | null = null;
    let frame = 0;
    const duration = 600;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const ease = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      displayRef.current = Math.floor(startValue + (value - startValue) * ease);
      setDisplayValue(displayRef.current);
      if (progress < 1) {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <Text style={style}>Rp {displayValue.toLocaleString('id-ID')}</Text>;
});

/**
 * Penanda sesi: animasi dashboard hanya berjalan sekali saat initial load.
 * Variabel module-level ini bertahan antar navigasi, tapi reset saat app restart.
 */
let hasPlayedInitialAnimation = false;

export default function DashboardScreen() {
  const router = useRouter();
  const { userName, dailyTarget, setDailyTarget } = useSettingsStore();
  const colors = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [isLoading, setIsLoading] = useState(true);
  const [shouldAnimate, setShouldAnimate] = useState(false);
  

  const [saldoBersih, setSaldoBersih] = useState(0);
  const [dailyExpense, setDailyExpense] = useState(0);
  const [totalIncome, setTotalIncome] = useState(0);
  const [totalExpense, setTotalExpense] = useState(0);
  const [totalGrabProfit, setTotalGrabProfit] = useState(0);
  const [isTargetModalVisible, setIsTargetModalVisible] = useState(false);
  const [tempTarget, setTempTarget] = useState('100000');
  const [recentActivities, setRecentActivities] = useState<ActivityItem[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [grabLogs, setGrabLogs] = useState<GrabLog[]>([]);
  const [savingGoals, setSavingGoals] = useState<(SavingGoal & { current_amount: number })[]>([]);
  const [totalSavings, setTotalSavings] = useState(0);
  const [isAddSavingModalVisible, setIsAddSavingModalVisible] = useState(false);
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [savingAmount, setSavingAmount] = useState('');
  const [newTaskText, setNewTaskText] = useState('');
  const [savingRecords, setSavingRecords] = useState<SavingRecord[]>([]);
  const [isHistoryModalVisible, setIsHistoryModalVisible] = useState(false);
  const [historyGoalId, setHistoryGoalId] = useState<string | null>(null);
  const [taskExpiresAt, setTaskExpiresAt] = useState<Date | null>(null);
  const [showTaskDatePicker, setShowTaskDatePicker] = useState(false);
  const [showTaskTimePicker, setShowTaskTimePicker] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'Synced' | 'Syncing...' | 'Offline Mode' | 'Pending Queue'>('Synced');
  const [savingReminderMsg, setSavingReminderMsg] = useState<string | null>(null);
  const [goalToDelete, setGoalToDelete] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      if (state.isConnected === false) {
        setSyncStatus('Offline Mode');
      } else {
        setSyncStatus('Synced');
      }
    });
    return () => unsubscribe();
  }, []);

  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (shouldAnimate) {
      const timer = setTimeout(() => {
        setShouldAnimate(false);
      }, 1000); // Tunggu animasi selesai
      return () => clearTimeout(timer);
    }
  }, [shouldAnimate]);

  const fetchDashboardData = useCallback(async () => {
    try {

      const todayStr = new Date().toISOString().substring(0, 10);
      // Grafik paling jauh membandingkan 2 x 30 hari.
      const chartSince = new Date(Date.now() - 61 * 86400000).toISOString().substring(0, 10);

      let totals = { income: 0, expense: 0, todayExpense: 0 };
      let recentTransactions: Transaction[] = [];
      let grabProfit = 0;
      let recentGrabLogs: GrabLog[] = [];
      let chartLogs: GrabLog[] = [];
      let fetchedTasks: TaskRow[] = [];
      let fetchedSavingGoals: SavingGoal[] = [];
      let fetchedSavingRecords: SavingRecord[] = [];

      try {
        [totals, recentTransactions] = await Promise.all([
          getTransactionTotals('default-user', todayStr),
          getRecentTransactions('default-user', 5),
        ]);
      } catch (e) {
        console.error('Error fetching transactions:', e);
      }

      try {
        [grabProfit, recentGrabLogs, chartLogs] = await Promise.all([
          getGrabProfitTotal('default-user'),
          getRecentGrabLogs('default-user', 5),
          getGrabLogsSince('default-user', chartSince),
        ]);
      } catch (e) {
        console.error('Error fetching grab logs:', e);
      }

      try {
        fetchedTasks = await getTasksByUser('default-user');
      } catch (e) {
        console.error('Error fetching tasks:', e);
      }

      try {
        fetchedSavingGoals = await getSavingGoalsByUser('default-user');
        fetchedSavingRecords = await getSavingRecordsByUser('default-user');
      } catch (e) {
        console.error('Error fetching savings:', e);
      }

      if (!isMounted.current) return;

      setTasks(fetchedTasks);
      setGrabLogs(chartLogs);

      const goalsById = new Map(fetchedSavingGoals.map(g => [g.id, g]));
      const amountByGoal = new Map<string, number>();
      fetchedSavingRecords.forEach(r => {
        amountByGoal.set(r.saving_goal_id, (amountByGoal.get(r.saving_goal_id) ?? 0) + r.amount);
      });

      let sumSavings = 0;
      const goalsWithAmount = fetchedSavingGoals.map(goal => {
        const currentAmount = amountByGoal.get(goal.id) ?? 0;
        sumSavings += currentAmount;
        return { ...goal, current_amount: currentAmount };
      });
      setSavingGoals(goalsWithAmount);
      setTotalSavings(sumSavings);
      setSavingRecords(fetchedSavingRecords);

      // Check for saving reminders (Daily & Weekly)
      // Daily check
      const hasDailyGoal = fetchedSavingGoals.some(g => g.frequency === 'Harian' || g.frequency === 'Daily');
      const hasSavedDailyToday = fetchedSavingRecords.some(r => {
        const goal = goalsById.get(r.saving_goal_id);
        return r.date === todayStr && (goal?.frequency === 'Harian' || goal?.frequency === 'Daily');
      });
      
      // Weekly check
      const hasWeeklyGoal = fetchedSavingGoals.some(g => g.frequency === 'Mingguan' || g.frequency === 'Weekly');
      const hasSavedWeeklyThisWeek = fetchedSavingRecords.some(r => {
        const goal = goalsById.get(r.saving_goal_id);
        if (goal?.frequency === 'Mingguan' || goal?.frequency === 'Weekly') {
          const recordDate = new Date(r.date);
          const diffDays = (new Date().getTime() - recordDate.getTime()) / (1000 * 3600 * 24);
          return diffDays <= 7;
        }
        return false;
      });
      
      if (hasDailyGoal && !hasSavedDailyToday) {
        setSavingReminderMsg('Anda belum menabung untuk target harian Anda hari ini.');
      } else if (hasWeeklyGoal && !hasSavedWeeklyThisWeek) {
        setSavingReminderMsg('Anda belum menabung untuk target mingguan Anda minggu ini.');
      } else {
        setSavingReminderMsg(null);
      }

      setSaldoBersih(totals.income - totals.expense + grabProfit - sumSavings);
      setDailyExpense(totals.todayExpense);
      setTotalIncome(totals.income);
      setTotalExpense(totals.expense);
      setTotalGrabProfit(grabProfit);

      // Combine for recent activity
      const savingActivityMap = fetchedSavingRecords.map(r => {
        const goal = goalsById.get(r.saving_goal_id);
        return {
          type: 'saving' as const,
          data: { ...r, goal_title: goal ? goal.title : 'Tabungan' }
        };
      });

      const activities: ActivityItem[] = [
        ...recentTransactions.map(t => ({ type: 'transaction' as const, data: t })),
        ...recentGrabLogs.map(g => ({ type: 'grab' as const, data: g })),
        ...savingActivityMap
      ];

      activities.sort((a, b) => {
        const dateA = a.data.created_at ? new Date(a.data.created_at).getTime() : 0;
        const dateB = b.data.created_at ? new Date(b.data.created_at).getTime() : 0;
        return dateB - dateA;
      });

      if (!isMounted.current) return;
      setRecentActivities(activities.slice(0, 5));
    } catch (error) {
      if (!isMounted.current) return;
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      if (isMounted.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      // Animasi hanya berjalan saat initial load (pertama kali app dibuka)
      if (!hasPlayedInitialAnimation) {
        hasPlayedInitialAnimation = true;
        setShouldAnimate(true);
      }
      fetchDashboardData();
    }, [fetchDashboardData])
  );

  const addSavingAmount = async () => {
    if (!selectedGoalId || !savingAmount) return;
    const amountNum = parseInt(savingAmount.replace(/\D/g, ''), 10);
    if (isNaN(amountNum) || amountNum <= 0) return;

    if (amountNum > saldoBersih) {
      toast.error('Gagal! Saldo tidak mencukupi untuk menambah tabungan sebesar itu.');
      return;
    }

    const selectedGoal = savingGoals.find(g => g.id === selectedGoalId);
    if (selectedGoal) {
      const remaining = selectedGoal.target_amount - selectedGoal.current_amount;
      if (amountNum > remaining) {
        toast.error(`Gagal! Input melebihi sisa target tabungan. Kurang: Rp ${remaining.toLocaleString('id-ID')}`);
        return;
      }
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      await insertSavingRecord({
        id: Date.now().toString(),
        user_id: 'default-user',
        saving_goal_id: selectedGoalId,
        amount: amountNum,
        date: new Date().toISOString().substring(0, 10),
      });
      setIsAddSavingModalVisible(false);
      setSavingAmount('');
      setSelectedGoalId(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success('Berhasil! Setoran tabungan disimpan');
      fetchDashboardData();
      syncSavingReminders();
    } catch (error) {
      console.error('Failed to add saving record:', error);
    }
  };

  const addTask = async () => {
    if (!newTaskText.trim()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    const payload = {
      id: Date.now().toString(),
      user_id: 'default-user',
      title: newTaskText,
      is_completed: false,
      expires_at: taskExpiresAt ? taskExpiresAt.toISOString() : null
    };

    // Optimistic UI update
    setTasks(prev => [{ 
      ...payload, 
      synced: 0, 
      sync_action: 'INSERT', 
      created_at: new Date().toISOString() 
    } as TaskRow, ...prev]);
    setNewTaskText('');
    setTaskExpiresAt(null);

    try {
      await insertTask(payload);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success('Berhasil! Tugas ditambahkan');
      
      // Trigger instant push notification confirmation
      notifyTaskCreated(payload.title, taskExpiresAt);

      if (taskExpiresAt) {
        scheduleTaskAlarm(payload.id, payload.title, taskExpiresAt);
      }
    } catch (error) {
      console.error('Failed to save task:', error);
      fetchDashboardData(); // Revert on failure
    }
  };

  const toggleTask = async (id: string, currentStatus: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    // Optimistic UI update
    setTasks(prev => prev.map(t => t.id === id ? { ...t, is_completed: !currentStatus } : t));
    
    try {
      await updateTaskStatus(id, !currentStatus);
      const task = tasks.find(t => t.id === id);
      if (!currentStatus) { // Marked as completed
        cancelTaskAlarm(id);
      } else if (task && task.expires_at) { // Marked as incomplete, reschedule if it has expiry
        scheduleTaskAlarm(id, task.title, new Date(task.expires_at));
      }
    } catch (error) {
      console.error('Failed to update task:', error);
      fetchDashboardData();
    }
  };

  const extendTask = async (id: string, currentExpiresAt: string, amount: number, unit: 'day' | 'hour') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const date = new Date(currentExpiresAt);
    if (unit === 'day') {
      date.setDate(date.getDate() + amount);
    } else if (unit === 'hour') {
      date.setHours(date.getHours() + amount);
    }
    
    const newExpiresAt = date.toISOString();
    
    // Optimistic UI update
    setTasks(prev => prev.map(t => t.id === id ? { ...t, expires_at: newExpiresAt } : t));
    
    try {
      await updateTaskExpiresAt(id, newExpiresAt);
      const task = tasks.find(t => t.id === id);
      if (task && !task.is_completed) {
        scheduleTaskAlarm(id, task.title, date);
      }
    } catch (error) {
      console.error('Failed to extend task:', error);
      fetchDashboardData();
    }
  };

  const removeTask = async (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    // Optimistic UI update
    setTasks(prev => prev.filter(t => t.id !== id));
    
    try {
      await deleteTask(id);
      cancelTaskAlarm(id);
    } catch (error) {
      console.error('Failed to delete task:', error);
      fetchDashboardData();
    }
  };

  return (
    <View style={styles.container}>



      {/* Background Blobs */}
      <LinearGradient
        colors={['rgba(68, 138, 255, 0.15)', 'transparent']}
        style={styles.bgBlobTop}
      />
      <LinearGradient
        colors={['rgba(0, 230, 118, 0.1)', 'transparent']}
        style={styles.bgBlobBottom}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* HEADER */}
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <View style={styles.logoContainer}>
              <OmniTrackLogo width={32} height={34} />
            </View>
            <View style={{ marginLeft: 8 }}>
              <OmniTrackTypo width={84} height={14} style={{ marginBottom: 2 }} />
              <Text style={styles.headerSubtitle}>Halo, {userName || 'User'}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={styles.syncBadge}>
              <View style={[styles.syncDot, { backgroundColor: syncStatus === 'Synced' ? colors.GREEN : colors.AMBER }]} />
              <Text style={styles.syncText}>{syncStatus}</Text>
            </View>
            <TouchableOpacity 
              style={{ marginLeft: 10, padding: 4 }} 
              onPress={() => router.push('/settings' as any)}
            >
              <Settings color={colors.TEXT_PRIMARY} size={20} />
            </TouchableOpacity>
          </View>
        </View>

        {/* NET BALANCE HERO CARD */}
        {isLoading ? (
          <Skeleton width="100%" height={220} style={{ marginBottom: theme.spacing.lg }} />
        ) : (
          <Reanimated.View style={styles.heroCardWrapper}>
            <BlurView intensity={55} tint="dark" style={styles.heroCardGlass}>
              <LinearGradient
                colors={['rgba(255,255,255,0.12)', 'rgba(255,255,255,0.03)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFillObject}
              />
              <View style={styles.heroCardContent}>
            <View style={styles.heroHeader}>
              <Wallet color={colors.GRAY} size={20} />
              <Text style={styles.heroTitle}>Net Balance</Text>
            </View>
            
            <AnimatedNumber value={saldoBersih} style={styles.heroBalance} />

            <View style={styles.heroStatsContainer}>
              {/* Row 1: Income | Expense */}
              <View style={styles.heroStatsRow}>
                <TouchableOpacity 
                  style={styles.heroStat} 
                  onPress={() => router.push('/finance/transaction' as any)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.statIconContainer, { backgroundColor: 'rgba(0, 230, 118, 0.15)' }]}>
                    <TrendingUp color={colors.GREEN} size={16} />
                  </View>
                  <View style={styles.heroStatTextContainer}>
                    <Text style={styles.heroStatLabel}>Income</Text>
                    <AnimatedNumber value={totalIncome} style={styles.heroStatValue} />
                  </View>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.heroStat} 
                  onPress={() => router.push('/finance/transaction' as any)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.statIconContainer, { backgroundColor: 'rgba(255, 82, 82, 0.15)' }]}>
                    <TrendingDown color={colors.RED} size={16} />
                  </View>
                  <View style={styles.heroStatTextContainer}>
                    <Text style={styles.heroStatLabel}>Expense</Text>
                    <AnimatedNumber value={totalExpense} style={styles.heroStatValue} />
                  </View>
                </TouchableOpacity>
              </View>
              {/* Row 2: Grab Profit */}
              <View style={[styles.heroStatsRow, { marginTop: theme.spacing.md }]}>
                <TouchableOpacity 
                  style={styles.heroStat} 
                  onPress={() => router.push('/grab/log' as any)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.statIconContainer, { backgroundColor: 'rgba(68, 138, 255, 0.15)' }]}>
                    <Bike color={colors.GRAY} size={16} />
                  </View>
                  <View style={styles.heroStatTextContainer}>
                    <Text style={styles.heroStatLabel}>Grab Profit</Text>
                    <AnimatedNumber value={totalGrabProfit} style={styles.heroStatValue} />
                  </View>
                </TouchableOpacity>
              </View>
            </View>
              </View>
            </BlurView>
          </Reanimated.View>
        )}

        {/* BUDGET ALERT */}
        <Reanimated.View style={styles.section}>
          {isLoading ? (
            <Skeleton width="100%" height={80} />
          ) : (
            <BudgetAlert 
              dailyTarget={dailyTarget} 
              dailyExpense={dailyExpense} 
              onPress={() => {
                setTempTarget(dailyTarget.toString());
                setIsTargetModalVisible(true);
              }}
            />
          )}
        </Reanimated.View>

        {/* SAVING REMINDER BANNER */}
        {savingReminderMsg && (
          <Reanimated.View style={styles.section}>
            <GlassCard style={{ padding: theme.spacing.md, borderColor: colors.AMBER, borderWidth: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Banknote color={colors.AMBER} size={20} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={{ color: colors.TEXT_PRIMARY, fontWeight: '600', fontSize: 14 }}>Ingat Menabung!</Text>
                  <Text style={{ color: colors.TEXT_SECONDARY, fontSize: 12, marginTop: 2 }}>{savingReminderMsg}</Text>
                </View>
                <TouchableOpacity 
                  style={{ backgroundColor: colors.AMBER, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8 }}
                  onPress={() => {
                    toast.info('Silakan pilih target tabungan di bawah untuk menabung.');
                  }}
                >
                  <Text style={{ color: '#000', fontWeight: '600', fontSize: 12 }}>Nabung</Text>
                </TouchableOpacity>
              </View>
            </GlassCard>
          </Reanimated.View>
        )}

        {/* SAVING GOALS */}
        {savingGoals.length > 0 && (
          <Reanimated.View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Saving Goals</Text>
              <Text style={styles.sectionSubtitle}>Total: Rp {totalSavings.toLocaleString('id-ID')}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: theme.spacing.lg }}>
              {savingGoals.map(goal => {
                const progress = goal.target_amount > 0 ? Math.min(goal.current_amount / goal.target_amount, 1) : 0;
                const isComplete = goal.current_amount >= goal.target_amount;
                return (
                  <GlassCard key={goal.id} style={styles.savingCard}>
                    <TouchableOpacity 
                      onPress={() => {
                        setHistoryGoalId(goal.id);
                        setIsHistoryModalVisible(true);
                      }}
                      activeOpacity={0.7}
                    >
                      <View style={styles.savingHeader}>
                        <Text style={styles.savingTitle}>{goal.title}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          {isComplete && <CheckCircle2 color={colors.GREEN} size={16} style={{ marginRight: 8 }} />}
                          <TouchableOpacity 
                            onPress={() => {
                              setGoalToDelete(goal.id);
                            }}
                          >
                            <Trash2 color={colors.TEXT_TERTIARY} size={16} />
                          </TouchableOpacity>
                        </View>
                      </View>
                      <Text style={styles.savingAmountText}>Rp {goal.current_amount.toLocaleString('id-ID')} / Rp {goal.target_amount.toLocaleString('id-ID')}</Text>
                      
                      <View style={styles.progressBarContainer}>
                        <View style={[styles.progressBarFill, { width: `${progress * 100}%`, backgroundColor: isComplete ? colors.GREEN : colors.GRAY }]} />
                      </View>
                    </TouchableOpacity>
                    
                    <View style={styles.savingFooter}>
                      <Text style={styles.savingPercentText}>{Math.round(progress * 100)}%</Text>
                      {!isComplete && (
                        <TouchableOpacity 
                          style={styles.addSavingBtn} 
                          onPress={() => {
                            setSelectedGoalId(goal.id);
                            setIsAddSavingModalVisible(true);
                          }}
                        >
                          <Plus color={colors.GRAY} size={12} />
                          <Text style={styles.addSavingBtnText}>Tambah</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </GlassCard>
                );
              })}
            </ScrollView>
          </Reanimated.View>
        )}

        {/* GRAB WEEKLY CHART */}
        <Reanimated.View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Weekly Grab Analytics</Text>
            <Text style={styles.sectionSubtitle}>7-Day Performance</Text>
          </View>
          {isLoading ? (
            <Skeleton width="100%" height={240} />
          ) : (
            <WeeklyChart logs={grabLogs} />
          )}
        </Reanimated.View>

        {/* RECENT ACTIVITY */}
        <Reanimated.View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
            <TouchableOpacity onPress={() => router.push('/finance/history' as any)}>
              <Text style={{ color: colors.GRAY, fontSize: 12, fontWeight: '600' }}>Lihat Semua</Text>
            </TouchableOpacity>
          </View>
          {isLoading ? (
            <GlassCard style={styles.recentCard}>
              {[1, 2, 3].map(i => (
                <View key={i} style={styles.activityItem}>
                  <Skeleton width={36} height={36} borderRadius={18} style={{ marginRight: theme.spacing.md }} />
                  <View style={{ flex: 1 }}>
                    <Skeleton width={100} height={14} style={{ marginBottom: 6 }} />
                    <Skeleton width={70} height={10} />
                  </View>
                  <Skeleton width={60} height={14} />
                </View>
              ))}
            </GlassCard>
          ) : (
            <GlassCard style={styles.recentCard}>
              {recentActivities.length === 0 ? (
                <Text style={styles.emptyText}>No recent activities</Text>
              ) : (
                recentActivities.map((activity, index) => {
                  const isTransaction = activity.type === 'transaction';
                  const isSaving = activity.type === 'saving';
                  const id = activity.data.id;
                  const isIncome = isTransaction && (activity.data as Transaction).type === 'income';
                  const isExpense = isTransaction && (activity.data as Transaction).type === 'expense';
                  
                  let title = '';
                  let amount = 0;
                  let color: string = colors.TEXT_PRIMARY;
                  let Icon = Wallet;

                  if (isTransaction) {
                    title = (activity.data as Transaction).category || (isIncome ? 'Income' : 'Expense');
                    amount = (activity.data as Transaction).amount;
                    color = isIncome ? colors.GREEN : colors.RED;
                    Icon = isIncome ? TrendingUp : TrendingDown;
                  } else if (isSaving) {
                    title = `Tabungan: ${(activity.data as SavingRecord & { goal_title: string }).goal_title}`;
                    amount = (activity.data as SavingRecord).amount;
                    color = colors.AMBER;
                    Icon = Banknote;
                  } else {
                    title = 'Grab Session';
                    amount = (activity.data as GrabLog).total_profit;
                    color = colors.GREEN;
                    Icon = Bike;
                  }

                  return (
                    <View 
                      key={id} 
                      style={[
                        styles.activityItem, 
                        index === recentActivities.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 }
                      ]}
                    >
                      <View style={[styles.activityIcon, { backgroundColor: `${color}20` }]}>
                        <Icon color={color} size={18} />
                      </View>
                      <View style={styles.activityDetails}>
                        <Text style={styles.activityTitle}>{title}</Text>
                        {'note' in activity.data && activity.data.note ? (
                          <Text style={{ fontSize: 12, color: colors.TEXT_TERTIARY, marginTop: 2 }}>{activity.data.note}</Text>
                        ) : null}
                        <Text style={styles.activityDate}>
                          {formatRelativeTime(activity.data.created_at!)}
                        </Text>
                      </View>
                      <Text style={[styles.activityAmount, { color }]}>
                        {isExpense ? '-' : (isSaving ? '-' : '+')}Rp {amount.toLocaleString('id-ID')}
                      </Text>
                    </View>
                  );
                })
              )}
            </GlassCard>
          )}
        </Reanimated.View>

        {/* TASK MINI WIDGET */}
        <Reanimated.View style={styles.section}>
          <GlassCard style={styles.tasksCard}>
            <View style={styles.taskHeaderRow}>
              <Text style={styles.tasksTitle}>Tasks</Text>
            </View>
            
            <View style={styles.taskInputContainer}>
              <TextInput
                style={styles.taskInput}
                placeholder="Tambah tugas..."
                placeholderTextColor={colors.TEXT_TERTIARY}
                value={newTaskText}
                onChangeText={setNewTaskText}
                onSubmitEditing={addTask}
                maxLength={80}
              />
              <TouchableOpacity 
                style={styles.taskDateBtn} 
                onPress={() => setShowTaskDatePicker(true)}
              >
                <Calendar color={taskExpiresAt ? colors.GRAY : colors.TEXT_TERTIARY} size={20} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.taskAddBtn} onPress={addTask}>
                <Plus color={colors.BG} size={20} />
              </TouchableOpacity>
            </View>

            {showTaskDatePicker && (
              <DateTimePicker
                value={taskExpiresAt || new Date()}
                mode="date"
                display="default"
                themeVariant="dark"
                onChange={(_, selectedDate) => {
                  setShowTaskDatePicker(false);
                  if (selectedDate) {
                    setTaskExpiresAt(selectedDate);
                    setShowTaskTimePicker(true); // Buka time picker setelah pilih tanggal
                  }
                }}
              />
            )}

            {showTaskTimePicker && (
              <DateTimePicker
                value={taskExpiresAt || new Date()}
                mode="time"
                display="default"
                themeVariant="dark"
                onChange={(_, selectedTime) => {
                  setShowTaskTimePicker(false);
                  if (selectedTime) {
                    const newDate = taskExpiresAt ? new Date(taskExpiresAt) : new Date();
                    newDate.setHours(selectedTime.getHours());
                    newDate.setMinutes(selectedTime.getMinutes());
                    setTaskExpiresAt(newDate);
                  }
                }}
              />
            )}

            {isLoading ? (
              <View>
                <Skeleton width="100%" height={60} style={{ marginBottom: 10, borderRadius: 16 }} />
                <Skeleton width="100%" height={60} style={{ borderRadius: 16 }} />
              </View>
            ) : (
              <View>
                {tasks.slice(0, 4).map((task) => (
                  <TouchableOpacity
                    key={task.id}
                    style={[styles.taskItemCard, task.is_completed && { backgroundColor: 'rgba(0, 230, 118, 0.05)' }]}
                    onPress={() => toggleTask(task.id, task.is_completed)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.taskContent}>
                      {task.is_completed ? (
                        <CheckCircle2 color={colors.GREEN} size={24} />
                      ) : (
                        <Circle color={colors.TEXT_SECONDARY} size={24} />
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.taskText, task.is_completed && styles.taskTextDone]}>
                          {task.title}
                        </Text>
                        {task.expires_at && (() => {
                          const expireDate = new Date(task.expires_at);
                          const isExpired = expireDate < new Date() && !task.is_completed;
                          
                          const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
                          const dayName = days[expireDate.getDay()];
                          const formattedDate = `${dayName}, ${pad(expireDate.getHours())}:${pad(expireDate.getMinutes())}`;
                          
                          return (
                            <View style={styles.taskPopup}>
                              <View style={[styles.badgeBase, isExpired ? styles.badgeExpired : styles.badgeNormal]}>
                                <Text style={[styles.badgeText, isExpired ? styles.badgeTextExpired : styles.badgeTextNormal]}>
                                  {isExpired ? 'Lewat Waktu' : formattedDate}
                                </Text>
                              </View>
                              {isExpired && (
                                <View style={styles.extendButtons}>
                                  <TouchableOpacity 
                                    style={styles.extendBtn} 
                                    onPress={() => extendTask(task.id, task.expires_at!, 1, 'day')}
                                  >
                                    <Plus color={colors.TEXT_PRIMARY} size={12} />
                                    <Text style={styles.extendBtnText}>1 Hari</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity 
                                    style={styles.extendBtn} 
                                    onPress={() => extendTask(task.id, task.expires_at!, 3, 'hour')}
                                  >
                                    <Plus color={colors.TEXT_PRIMARY} size={12} />
                                    <Text style={styles.extendBtnText}>3 Jam</Text>
                                  </TouchableOpacity>
                                </View>
                              )}
                            </View>
                          );
                        })()}
                      </View>
                      <TouchableOpacity 
                        onPress={() => removeTask(task.id)} 
                        style={styles.taskDeleteBtn}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      >
                        <Trash2 color={colors.TEXT_TERTIARY} size={18} />
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </GlassCard>
        </Reanimated.View>

        {/* Padding for BottomNav */}
        <View style={{ height: 100 }} />
        </ScrollView>
      </KeyboardAvoidingView>


      {/* Target Modal */}
      <Modal
        visible={isTargetModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsTargetModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Atur Target Harian</Text>
            <TextInput
              style={styles.modalInput}
              keyboardType="numeric"
              value={formatRupiah(tempTarget)}
              onChangeText={(text) => {
                const numericValue = text.replace(/\D/g, '');
                setTempTarget(numericValue);
              }}
              placeholder="Masukkan target harian..."
              placeholderTextColor={colors.TEXT_TERTIARY}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setIsTargetModalVisible(false)}
              >
                <Text style={styles.modalBtnTextCancel}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSave]}
                onPress={() => {
                  const val = parseInt(tempTarget.replace(/\D/g, ''), 10);
                  if (!isNaN(val) && val >= 0 && val <= 10000000) {
                    setDailyTarget(val);
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    toast.success('Berhasil! Target harian diubah');
                  } else {
                    toast.error('Gagal! Target harian maksimal 10.000.000');
                    return;
                  }
                  setIsTargetModalVisible(false);
                }}
              >
                <Text style={styles.modalBtnTextSave}>Simpan</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Saving Modal */}
      <Modal
        visible={isAddSavingModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsAddSavingModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Tambah Tabungan</Text>
            <Text style={styles.modalSubtitle}>Akan memotong Saldo Bersih: Rp {saldoBersih.toLocaleString('id-ID')}</Text>
            <TextInput
              style={styles.modalInput}
              keyboardType="numeric"
              value={formatRupiah(savingAmount)}
              onChangeText={(text) => {
                const numericValue = text.replace(/\D/g, '');
                setSavingAmount(numericValue);
              }}
              placeholder="Masukkan nominal..."
              placeholderTextColor={colors.TEXT_TERTIARY}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => {
                  setIsAddSavingModalVisible(false);
                  setSavingAmount('');
                }}
              >
                <Text style={styles.modalBtnTextCancel}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSave]}
                onPress={addSavingAmount}
              >
                <Text style={styles.modalBtnTextSave}>Simpan</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Saving History Modal */}
      <Modal
        visible={isHistoryModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsHistoryModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Detail & Riwayat Tabungan</Text>
            {(() => {
              const selectedGoal = savingGoals.find(g => g.id === historyGoalId);
              if (!selectedGoal) return null;
              const remaining = selectedGoal.target_amount - selectedGoal.current_amount;
              const remainingPositive = remaining > 0 ? remaining : 0;
              return (
                <View style={styles.goalDetailContainer}>
                  <Text style={styles.goalDetailTitle}>{selectedGoal.title}</Text>
                  <View style={styles.goalDetailRow}>
                    <Text style={styles.goalDetailLabel}>Target:</Text>
                    <Text style={styles.goalDetailValue}>Rp {selectedGoal.target_amount.toLocaleString('id-ID')}</Text>
                  </View>
                  <View style={styles.goalDetailRow}>
                    <Text style={styles.goalDetailLabel}>Terkumpul:</Text>
                    <Text style={styles.goalDetailValue}>Rp {selectedGoal.current_amount.toLocaleString('id-ID')}</Text>
                  </View>
                  <View style={styles.goalDetailRow}>
                    <Text style={styles.goalDetailLabel}>Kurang:</Text>
                    <Text style={styles.goalDetailValue}>Rp {remainingPositive.toLocaleString('id-ID')}</Text>
                  </View>
                  <View style={styles.goalDetailRow}>
                    <Text style={styles.goalDetailLabel}>Sumber:</Text>
                    <Text style={styles.goalDetailValue}>{selectedGoal.source}</Text>
                  </View>
                  {selectedGoal.frequency && (
                    <View style={styles.goalDetailRow}>
                      <Text style={styles.goalDetailLabel}>Frekuensi:</Text>
                      <Text style={styles.goalDetailValue}>{selectedGoal.frequency}</Text>
                    </View>
                  )}
                  {selectedGoal.target_date && (
                    <View style={styles.goalDetailRow}>
                      <Text style={styles.goalDetailLabel}>Target Waktu:</Text>
                      <Text style={styles.goalDetailValue}>{selectedGoal.target_date}</Text>
                    </View>
                  )}
                  {selectedGoal.notes && (
                    <View style={styles.goalDetailRow}>
                      <Text style={styles.goalDetailLabel}>Catatan:</Text>
                      <Text style={styles.goalDetailValue}>{selectedGoal.notes}</Text>
                    </View>
                  )}
                </View>
              );
            })()}
            <Text style={[styles.modalSubtitle, { textAlign: 'left', marginTop: 15, marginBottom: 5, fontWeight: 'bold' }]}>Riwayat Setoran</Text>
            <ScrollView style={{ maxHeight: 200 }}>
              {savingRecords
                .filter(r => r.saving_goal_id === historyGoalId)
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .map(record => (
                  <View key={record.id} style={styles.historyItem}>
                    <View style={styles.historyRow}>
                      <Text style={styles.historyDate}>{record.date}</Text>
                      <Text style={styles.historyAmount}>+Rp {record.amount.toLocaleString('id-ID')}</Text>
                    </View>
                  </View>
                ))}
              {savingRecords.filter(r => r.saving_goal_id === historyGoalId).length === 0 && (
                <Text style={styles.emptyText}>Belum ada riwayat tabungan.</Text>
              )}
            </ScrollView>
            <View style={[styles.modalButtons, { marginTop: theme.spacing.md }]}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel, { marginRight: 0 }]}
                onPress={() => {
                  setIsHistoryModalVisible(false);
                  setHistoryGoalId(null);
                }}
              >
                <Text style={styles.modalBtnTextCancel}>Tutup</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Goal Modal */}
      <Modal
        visible={!!goalToDelete}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setGoalToDelete(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Hapus Tabungan</Text>
            <Text style={styles.modalSubtitle}>Apakah Anda yakin ingin menghapus target tabungan ini?</Text>
            <View style={[styles.modalButtons, { marginTop: theme.spacing.md }]}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setGoalToDelete(null)}
              >
                <Text style={styles.modalBtnTextCancel}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSave, { backgroundColor: colors.RED }]}
                onPress={async () => {
                  if (!goalToDelete) return;
                  try {
                    await deleteSavingGoal(goalToDelete);
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    toast.success('Berhasil! Tabungan dihapus');
                    setGoalToDelete(null);
                    fetchDashboardData();
                    syncSavingReminders();
                  } catch(e) {
                    toast.error('Gagal menghapus tabungan');
                  }
                }}
              >
                <Text style={[styles.modalBtnTextSave, { color: '#FFF' }]}>Hapus</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const getStyles = (colors: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.BG,
  },
  bgBlobTop: {
    position: 'absolute',
    top: -150,
    left: -100,
    width: 400,
    height: 400,
    borderRadius: 200,
    opacity: 0.8,
  },
  bgBlobBottom: {
    position: 'absolute',
    bottom: -150,
    right: -100,
    width: 400,
    height: 400,
    borderRadius: 200,
    opacity: 0.6,
  },
  scrollContent: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.xl + 20,
    paddingBottom: 160, // Extra padding for FAB and Bottom Nav
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.xl,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoContainer: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.sm,
  },
  logoGlow: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    opacity: 0.8,
  },
  logoInner: {
    width: 14,
    height: 14,
    backgroundColor: colors.BG,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.TEXT_PRIMARY,
  },
  headerTitle: {
    fontSize: theme.fontSize.lg,
    fontWeight: 'bold',
    color: colors.TEXT_PRIMARY,
  },
  headerSubtitle: {
    fontSize: theme.fontSize.xs,
    color: colors.TEXT_SECONDARY,
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.CARD,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.BORDER,
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  syncText: {
    color: colors.TEXT_SECONDARY,
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  heroCardWrapper: {
    borderRadius: 24,
    marginBottom: theme.spacing.lg,
    backgroundColor: colors.BG === '#050505' ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.85)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  heroCardGlass: {
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.BORDER,
  },
  heroCardContent: {
    padding: theme.spacing.lg,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  heroTitle: {
    color: colors.TEXT_SECONDARY,
    fontSize: theme.fontSize.sm,
    fontWeight: '600',
    marginLeft: theme.spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  heroBalance: {
    fontSize: 36,
    fontWeight: 'bold',
    color: colors.TEXT_PRIMARY,
    marginBottom: theme.spacing.xl,
    letterSpacing: -0.5,
  },
  heroStatsContainer: {
    borderTopWidth: 1,
    borderTopColor: colors.BORDER,
    paddingTop: theme.spacing.md,
  },
  heroStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroStat: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  statIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.sm,
  },
  heroStatTextContainer: {
    flex: 1,
  },
  heroStatLabel: {
    color: colors.TEXT_TERTIARY,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroStatValue: {
    color: colors.TEXT_PRIMARY,
    fontSize: theme.fontSize.sm,
    fontWeight: '600',
    marginTop: 2,
  },
  section: {
    marginBottom: theme.spacing.lg,
  },
  sectionHeader: {
    marginBottom: theme.spacing.md,
    marginLeft: theme.spacing.xs,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.TEXT_PRIMARY,
  },
  sectionSubtitle: {
    fontSize: theme.fontSize.xs,
    color: colors.TEXT_TERTIARY,
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  recentCard: {
  },
  emptyText: {
    color: colors.TEXT_TERTIARY,
    textAlign: 'center',
    fontStyle: 'italic',
    padding: theme.spacing.md,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.BORDER,
  },
  activityIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.md,
  },
  activityDetails: {
    flex: 1,
  },
  activityTitle: {
    color: colors.TEXT_PRIMARY,
    fontSize: theme.fontSize.sm,
    fontWeight: '500',
  },
  activityDate: {
    color: colors.TEXT_TERTIARY,
    fontSize: 11,
    marginTop: 4,
  },
  activityAmount: {
    fontSize: theme.fontSize.sm,
    fontWeight: '600',
  },
  tasksCard: {
  },
  taskHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  tasksTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.TEXT_PRIMARY,
  },
  viewAllText: {
    color: colors.TEXT_SECONDARY,
    fontSize: theme.fontSize.xs,
    flexDirection: 'row',
    alignItems: 'center',
  },
  taskInputContainer: {
    flexDirection: 'row',
    marginBottom: theme.spacing.md,
  },
  taskInput: {
    flex: 1,
    backgroundColor: colors.CARD,
    borderWidth: 1,
    borderColor: colors.BORDER,
    borderRadius: 24,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    color: colors.TEXT_PRIMARY,
    marginRight: theme.spacing.sm,
  },
  taskAddBtn: {
    backgroundColor: colors.GRAY,
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  taskItemCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.BORDER,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  taskContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  taskDeleteBtn: {
    padding: theme.spacing.xs,
    marginLeft: theme.spacing.sm,
  },
  taskText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.TEXT_PRIMARY,
    marginLeft: theme.spacing.md,
  },
  taskTextDone: {
    color: colors.TEXT_TERTIARY,
    textDecorationLine: 'line-through',
  },
  taskDateBtn: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.sm,
    marginRight: theme.spacing.sm,
  },
  taskPopup: {
    marginTop: 6,
    marginLeft: theme.spacing.md,
    alignItems: 'flex-start',
  },
  badgeBase: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  badgeNormal: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderColor: colors.BORDER,
  },
  badgeExpired: {
    backgroundColor: 'rgba(255,59,48,0.1)',
    borderColor: 'rgba(255,59,48,0.3)',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  badgeTextNormal: {
    color: colors.TEXT_SECONDARY,
  },
  badgeTextExpired: {
    color: colors.RED,
  },
  extendButtons: {
    flexDirection: 'row',
    marginTop: 8,
    gap: 8,
  },
  extendBtn: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.BORDER,
    flexDirection: 'row',
    alignItems: 'center',
  },
  extendBtnText: {
    fontSize: 10,
    color: colors.TEXT_PRIMARY,
    fontWeight: '600',
    marginLeft: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '80%',
    backgroundColor: colors.BG,
    borderRadius: 20,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: colors.BORDER,
  },
  modalTitle: {
    fontSize: theme.fontSize.md,
    fontWeight: 'bold',
    color: colors.TEXT_PRIMARY,
    marginBottom: theme.spacing.md,
    textAlign: 'center',
  },
  modalInput: {
    backgroundColor: colors.CARD,
    borderWidth: 1,
    borderColor: colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    color: colors.TEXT_PRIMARY,
    marginBottom: theme.spacing.md,
    fontSize: theme.fontSize.md,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  modalBtn: {
    flex: 1,
    paddingVertical: theme.spacing.sm,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalBtnCancel: {
    backgroundColor: colors.CARD,
    marginRight: theme.spacing.sm,
  },
  modalBtnSave: {
    backgroundColor: colors.GRAY,
  },
  modalBtnTextCancel: {
    color: colors.TEXT_SECONDARY,
    fontWeight: '600',
  },
  modalBtnTextSave: {
    color: colors.BG,
    fontWeight: '600',
  },
  modalSubtitle: {
    color: colors.TEXT_SECONDARY,
    fontSize: theme.fontSize.xs,
    marginBottom: theme.spacing.sm,
    textAlign: 'center',
  },
  goalDetailContainer: {
    backgroundColor: colors.CARD,
    padding: theme.spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.BORDER,
    marginBottom: 10,
  },
  goalDetailTitle: {
    color: colors.TEXT_PRIMARY,
    fontSize: theme.fontSize.md,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  goalDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  goalDetailLabel: {
    color: colors.TEXT_SECONDARY,
    fontSize: theme.fontSize.xs,
  },
  goalDetailValue: {
    color: colors.TEXT_PRIMARY,
    fontSize: theme.fontSize.xs,
    fontWeight: '600',
  },
  historyItem: {
    borderBottomWidth: 1,
    borderBottomColor: colors.BORDER,
    paddingVertical: theme.spacing.sm,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyDate: {
    color: colors.TEXT_SECONDARY,
    fontSize: theme.fontSize.sm,
  },
  historyAmount: {
    color: colors.GREEN,
    fontWeight: '600',
    fontSize: theme.fontSize.sm,
  },
  savingCard: {
    width: 280,
    marginRight: theme.spacing.md,
  },
  savingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.xs,
  },
  savingTitle: {
    color: colors.TEXT_PRIMARY,
    fontWeight: '600',
    fontSize: theme.fontSize.lg,
  },
  savingAmountText: {
    color: colors.TEXT_SECONDARY,
    fontSize: theme.fontSize.sm,
    marginBottom: theme.spacing.md,
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: colors.CARD,
    borderRadius: 4,
    marginBottom: theme.spacing.sm,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  savingFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  savingPercentText: {
    color: colors.TEXT_PRIMARY,
    fontSize: theme.fontSize.sm,
    fontWeight: 'bold',
  },
  addSavingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.CARD,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  addSavingBtnText: {
    color: colors.TEXT_PRIMARY,
    fontSize: 12,
    marginLeft: 4,
    fontWeight: '600',
  },
  fab: {
    position: 'absolute',
    bottom: 100,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.GRAY,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: colors.GRAY,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 50,
  },
  bottomSheetContent: {
    flex: 1,
    padding: theme.spacing.lg,
    paddingBottom: theme.spacing.xl,
  },
  bottomSheetTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.TEXT_PRIMARY,
    marginBottom: theme.spacing.lg,
    textAlign: 'center',
  },
  bottomSheetGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  bottomSheetItem: {
    alignItems: 'center',
  },
  bottomSheetIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  bottomSheetLabel: {
    color: colors.TEXT_PRIMARY,
    fontSize: theme.fontSize.sm,
    fontWeight: '500',
  },
});

