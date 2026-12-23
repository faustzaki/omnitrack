// app/(tabs)/index.tsx
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Modal, Image } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Plus, CheckCircle2, Circle, TrendingUp, TrendingDown, Wallet, Trash2, Calendar, Banknote, Settings, ChevronDown, ChevronUp, Clock, Flag, Repeat } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Ellipse, Path } from 'react-native-svg';
import DateTimePicker from '@react-native-community/datetimepicker';
import NetInfo from '@react-native-community/netinfo';

import { useSettingsStore } from '../../src/stores/settingsStore';
import { useRouter } from 'expo-router';

import { GlassCard } from '../../src/modules/shared/GlassCard';
import { BudgetAlert } from '../../src/modules/finance/BudgetAlert';
import { CashflowChart } from '../../src/modules/finance/CashflowChart';
import { toast } from '../../src/lib/toast';
import { getTransactionsByUser, getTasksByUser, insertTask, updateTaskStatus, deleteTask, updateTaskExpiresAt, updateTaskDetails, getSavingGoalsByUser, getSavingRecordsByUser, insertSavingRecord, deleteSavingGoal, calculateNextDueDate } from '../../src/services/localDb';
import type { Transaction, TaskRow, SavingGoal, SavingRecord, TaskPriority, TaskReminderType, TaskRepeatType } from '../../src/types';
import theme, { useThemeColors } from '../../src/constants/theme';
import { OmniTrackLogo } from '../../src/modules/shared/BrandAssets';
import { syncSavingReminders, scheduleTaskAlarm, cancelTaskAlarm, notifyTaskCreated } from '../../src/services/notificationService';



type ActivityItem = 
  | { type: 'transaction'; data: Transaction }
  | { type: 'saving'; data: SavingRecord & { goal_title: string } };

const pad = (n: number) => n.toString().padStart(2, '0');

// Orbit wheel geometry — elips 30° dengan gap kanan-atas, ngikut mark
const ORBIT_SIZE = 240;
const ORBIT_C = ORBIT_SIZE / 2;
const ORBIT_RX = 96;
const ORBIT_RY = 76;

const formatCustomDate = (date: Date) => {
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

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



// Static placeholder — the old shimmer looped Animated.timing forever while loading.
const Skeleton = ({ width, height, borderRadius = theme.radius.md, style }: any) => (
  <View style={[{ width, height, borderRadius, backgroundColor: 'rgba(245, 240, 220, 0.06)' }, style]} />
);

// Plain text. The old version drove requestAnimationFrame for 1.2s per number and
// re-rendered the dashboard every frame.
const AnimatedNumber = ({ value, style }: { value: number, style?: any }) => (
  <Text style={style}>Rp {value.toLocaleString('id-ID')}</Text>
);

export default function DashboardScreen() {
  const router = useRouter();
  const { userName, dailyTarget, setDailyTarget } = useSettingsStore();
  const colors = useThemeColors();
  const styles = getStyles(colors);
  const [isLoading, setIsLoading] = useState(true);
  

  const [saldoBersih, setSaldoBersih] = useState(0);
  const [dailyExpense, setDailyExpense] = useState(0);
  const [totalIncome, setTotalIncome] = useState(0);
  const [totalExpense, setTotalExpense] = useState(0);
  const [isTargetModalVisible, setIsTargetModalVisible] = useState(false);
  const [tempTarget, setTempTarget] = useState('100000');
  const [recentActivities, setRecentActivities] = useState<ActivityItem[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [savingGoals, setSavingGoals] = useState<(SavingGoal & { current_amount: number })[]>([]);
  const [totalSavings, setTotalSavings] = useState(0);
  const [isAddSavingModalVisible, setIsAddSavingModalVisible] = useState(false);
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [savingAmount, setSavingAmount] = useState('');
  const [newTaskText, setNewTaskText] = useState('');
  const [savingRecords, setSavingRecords] = useState<SavingRecord[]>([]);
  const [isHistoryModalVisible, setIsHistoryModalVisible] = useState(false);
  const [historyGoalId, setHistoryGoalId] = useState<string | null>(null);
  const [taskDueDate, setTaskDueDate] = useState<Date | null>(null);
  const [showTaskDatePicker, setShowTaskDatePicker] = useState(false);
  const [isTaskModalVisible, setIsTaskModalVisible] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'Synced' | 'Syncing...' | 'Offline Mode' | 'Pending Queue'>('Synced');
  const [savingReminderMsg, setSavingReminderMsg] = useState<string | null>(null);
  const [goalToDelete, setGoalToDelete] = useState<string | null>(null);
  const [activeSegment, setActiveSegment] = useState<'flow' | 'goals' | 'activity' | 'tasks'>('flow');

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

  const fetchDashboardData = useCallback(async () => {
    try {

      let transactions: Transaction[] = [];
      let fetchedTasks: TaskRow[] = [];
      let fetchedSavingGoals: SavingGoal[] = [];
      let fetchedSavingRecords: SavingRecord[] = [];

      try {
        transactions = await getTransactionsByUser('default-user');
      } catch (e) {
        console.error('Error fetching transactions:', e);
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
      setAllTransactions(transactions);

      let sumSavings = 0;
      const goalsWithAmount = fetchedSavingGoals.map(goal => {
        const goalRecords = fetchedSavingRecords.filter(r => r.saving_goal_id === goal.id);
        const currentAmount = goalRecords.reduce((sum, r) => sum + r.amount, 0);
        sumSavings += currentAmount;
        return { ...goal, current_amount: currentAmount };
      });
      setSavingGoals(goalsWithAmount);
      setTotalSavings(sumSavings);
      setSavingRecords(fetchedSavingRecords);

      // Check for saving reminders (Daily & Weekly)
      const todayStr = new Date().toISOString().substring(0, 10);
      
      // Daily check
      const hasDailyGoal = fetchedSavingGoals.some(g => g.frequency === 'Harian' || g.frequency === 'Daily');
      const hasSavedDailyToday = fetchedSavingRecords.some(r => {
        const goal = fetchedSavingGoals.find(g => g.id === r.saving_goal_id);
        return r.date === todayStr && (goal?.frequency === 'Harian' || goal?.frequency === 'Daily');
      });
      
      // Weekly check
      const hasWeeklyGoal = fetchedSavingGoals.some(g => g.frequency === 'Mingguan' || g.frequency === 'Weekly');
      const hasSavedWeeklyThisWeek = fetchedSavingRecords.some(r => {
        const goal = fetchedSavingGoals.find(g => g.id === r.saving_goal_id);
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

      let currentTotalIncome = 0;
      let currentTotalExpense = 0;
      let todayExpense = 0;

      transactions.forEach(t => {
        if (t.type === 'income') currentTotalIncome += t.amount;
        if (t.type === 'expense') {
          currentTotalExpense += t.amount;
          if (t.date === todayStr) {
            todayExpense += t.amount;
          }
        }
      });

      setSaldoBersih(currentTotalIncome - currentTotalExpense - sumSavings);
      setDailyExpense(todayExpense);
      setTotalIncome(currentTotalIncome);
      setTotalExpense(currentTotalExpense);

      // Combine for recent activity
      const savingActivityMap = fetchedSavingRecords.map(r => {
        const goal = fetchedSavingGoals.find(g => g.id === r.saving_goal_id);
        return {
          type: 'saving' as const,
          data: { ...r, goal_title: goal ? goal.title : 'Tabungan' }
        };
      });

      const activities: ActivityItem[] = [
        ...transactions.map(t => ({ type: 'transaction' as const, data: t })),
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

  const openNewTaskModal = () => {
    setNewTaskText('');
    setTaskDueDate(null);
    setIsTaskModalVisible(true);
  };

  const openEditTaskModal = (task: TaskRow) => {
    router.push({ pathname: '/tasks/editor', params: { mode: 'edit', id: task.id } });
  };

  const openFullEditorFromQuickAdd = () => {
    setIsTaskModalVisible(false);
    const dueDateStr = taskDueDate ? taskDueDate.toISOString().split('T')[0] : '';
    router.push({ pathname: '/tasks/editor', params: { mode: 'create', title: newTaskText, dueDate: dueDateStr } });
  };

  const quickSaveTaskForm = async () => {
    if (!newTaskText.trim()) {
      toast.error('Gagal! Judul tugas wajib diisi.');
      return;
    }
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    const dueDateStr = taskDueDate ? taskDueDate.toISOString().split('T')[0] : null;

    // Add new (Quick Add defaults)
    const newId = Date.now().toString();
    const payload = {
      id: newId,
      user_id: 'default-user',
      title: newTaskText,
      is_completed: false,
      notes: null,
      due_date: dueDateStr,
      due_time: null,
      priority: 'medium' as TaskPriority,
      reminder_type: 'none' as TaskReminderType,
      repeat_type: 'none' as TaskRepeatType,
      repeat_custom_config: null,
      expires_at: null,
      reminder_advance: null,
      completed_at: null,
      series_id: newId,
      source_task_id: null
    };

    // Optimistic UI update
    setTasks(prev => [{ 
      ...payload, 
      synced: 0, 
      sync_action: 'INSERT', 
      created_at: new Date().toISOString() 
    } as TaskRow, ...prev]);

    try {
      await insertTask(payload as any);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success('Berhasil! Tugas cepat ditambahkan');
      scheduleTaskAlarm(payload as TaskRow);
    } catch (error) {
      console.error('Failed to save task:', error);
      fetchDashboardData(); // Revert on failure
    }
    
    setIsTaskModalVisible(false);
  };

  const toggleTask = async (id: string, currentStatus: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    const now = new Date().toISOString();
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    const willBeCompleted = !currentStatus;

    if (willBeCompleted && task.repeat_type && task.repeat_type !== 'none' && task.due_date) {
      // SPAWNING LOGIC for recurring tasks
      // 1. Mark current as completed
      const updatedCurrentTask = { ...task, is_completed: true, completed_at: now };
      
      // 2. Spawn next occurrence
      const nextDueDateStr = calculateNextDueDate(task.due_date, task.repeat_type as TaskRepeatType, task.repeat_custom_config);
      const newTaskId = Date.now().toString();
      const nextTask = {
        ...task,
        id: newTaskId,
        is_completed: false,
        completed_at: null,
        due_date: nextDueDateStr,
        created_at: now,
        updated_at: now,
        source_task_id: task.id,
        series_id: task.series_id || task.id, // ensure series_id is set
        synced: 0,
        sync_action: 'INSERT' as const
      };

      // Optimistic UI
      setTasks(prev => {
        const filtered = prev.map(t => t.id === id ? updatedCurrentTask : t);
        return [nextTask as TaskRow, ...filtered];
      });

      try {
        // Execute DB updates
        await updateTaskStatus(id, true);
        await insertTask(nextTask);
        cancelTaskAlarm(id);
        scheduleTaskAlarm(nextTask as TaskRow);
        toast.success(`Selesai! Tugas baru dijadwalkan ke ${nextDueDateStr}`);
      } catch (error) {
        console.error('Failed to complete recurring task:', error);
        fetchDashboardData();
      }
    } else {
      // Standard completion logic for non-recurring or incomplete recurring tasks
      setTasks(prev => prev.map(t => t.id === id ? { ...t, is_completed: willBeCompleted, completed_at: willBeCompleted ? now : null } : t));
      
      try {
        await updateTaskStatus(id, willBeCompleted);
        if (willBeCompleted) {
          cancelTaskAlarm(id);
        } else {
          scheduleTaskAlarm(task);
        }
      } catch (error) {
        console.error('Failed to update task:', error);
        fetchDashboardData();
      }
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
    setIsTaskModalVisible(false);
  };

  return (
    <View style={styles.container}>



      {/* Background Blobs */}
      <LinearGradient
        colors={[colors.VIOLET_WASH, 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.bgBlobTop}
      />
      {/* one glow per screen, per UI_UX.md §5 — the lime blob competed with the AMAN card */}


      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* BRAND BAND */}
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <View style={styles.logoSquircle}>
              <OmniTrackLogo width={26} height={26} />
            </View>
            <View style={{ marginLeft: 12 }}>
              <Image
                source={require('../../assets/images/omnitrack-wordmark.png')}
                style={{ width: 118, height: 29 }}
                resizeMode="contain"
              />
              <Text style={styles.headerSubtitle}>{userName ? `Halo, ${userName}` : 'Halo'}</Text>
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
              <Settings color={colors.TEXT_SECONDARY} size={20} />
            </TouchableOpacity>
          </View>
        </View>

        {/* HERO — ORBIT WHEEL: ellips terbuka mirip mark, progres target harian */}
        {isLoading ? (
          <Skeleton width="100%" height={300} style={{ marginBottom: theme.spacing.lg }} />
        ) : (
          (() => {
            const TARGET_GLYPHS = 40;
            const filledGlyphs = Math.max(0, Math.min(TARGET_GLYPHS, Math.round((Math.min(dailyExpense / Math.max(dailyTarget, 1), 1)) * TARGET_GLYPHS)));
            const remainingBudget = Math.max(dailyTarget - dailyExpense, 0);
            return (
              <View style={styles.heroCardWrapper}>
                <View style={[styles.heroCardGlass, { backgroundColor: colors.CARD }]}>
                  <Image source={require('../../assets/noise.png')} style={styles.grainTile} resizeMode="repeat" />
                  <View style={styles.orbitZone}>
                    <Svg width={ORBIT_SIZE} height={ORBIT_SIZE}>
                      {/* elips terbuka: stroke utuh kiri-atas→kanan-bawah, GAP fisik di kanan-atas seperti mark.
                          Dash = jalur: 240 gap di awal (dashoffset 380), sisa stroke solid 456. */}
                      <Ellipse
                        cx={ORBIT_C} cy={ORBIT_C} rx={ORBIT_RX} ry={ORBIT_RY}
                        rotation={-28} origin={`${ORBIT_C}, ${ORBIT_C}`}
                        stroke="rgba(245,240,220,0.12)" strokeWidth={13}
                        fill="none" strokeDasharray="456 2000" strokeDashoffset={380} strokeLinecap="round"
                      />
                      <Ellipse
                        cx={ORBIT_C} cy={ORBIT_C} rx={ORBIT_RX} ry={ORBIT_RY}
                        rotation={-28} origin={`${ORBIT_C}, ${ORBIT_C}`}
                        stroke="#D4E84A" strokeWidth={13} fill="none"
                        strokeDasharray={`${Math.max(filledGlyphs * 11.4, filledGlyphs > 0 ? 13 : 0)} 2000`} strokeDashoffset={380}
                        strokeLinecap="round"
                      />
                      {/* sparkle 4 titik di kanan gap */}
                      <Path
                        d="M 207 43 c 3 0 5 2 5 6 c 0 -4 2 -6 5 -6 c -3 0 -5 -2 -5 -6 c 0 4 -2 6 -5 6"
                        stroke={colors.TEXT_PRIMARY} strokeWidth={2.5} fill="none"
                      />
                    </Svg>
                    <View style={styles.orbitCenter}>
                      <Text style={styles.heroTitle}>SALDO BERSIH</Text>
                      <AnimatedNumber value={saldoBersih} style={styles.heroBalance} />
                      <Text style={styles.heroTargetNote}>
                        Sisa budget hari ini  Rp {remainingBudget.toLocaleString('id-ID')}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.heroStatsContainer}>
                    <TouchableOpacity style={styles.heroStat} onPress={() => router.push('/finance/transaction' as any)} activeOpacity={0.7}>
                      <View style={[styles.statIconContainer, { backgroundColor: colors.LIME_WASH }]}>
                        <TrendingUp color={colors.GREEN} size={16} />
                      </View>
                      <View style={styles.heroStatTextContainer}>
                        <Text style={styles.heroStatLabel}>Income</Text>
                        <AnimatedNumber value={totalIncome} style={styles.heroStatValue} />
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.heroStat} onPress={() => router.push('/finance/transaction' as any)} activeOpacity={0.7}>
                      <View style={[styles.statIconContainer, { backgroundColor: colors.RED_WASH }]}>
                        <TrendingDown color={colors.RED} size={16} />
                      </View>
                      <View style={styles.heroStatTextContainer}>
                        <Text style={styles.heroStatLabel}>Expense</Text>
                        <AnimatedNumber value={totalExpense} style={styles.heroStatValue} />
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.heroStat} onPress={() => router.push('/finance/saving' as any)} activeOpacity={0.7}>
                      <View style={[styles.statIconContainer, { backgroundColor: colors.VIOLET_WASH }]}>
                        <Banknote color={colors.VIOLET} size={16} />
                      </View>
                      <View style={styles.heroStatTextContainer}>
                        <Text style={styles.heroStatLabel}>Tabungan</Text>
                        <AnimatedNumber value={totalSavings} style={styles.heroStatValue} />
                      </View>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })()
        )}

        {/* BUDGET ALERT */}
        <View style={styles.section}>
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
        </View>

        {/* SAVING REMINDER BANNER */}
        {savingReminderMsg && (
          <View style={styles.section}>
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
          </View>
        )}

        {/* SEGMENTED ZONE — satu kartu, ganti konten via tab */}
        <View style={styles.section}>
          <View style={styles.segTrack}>
            {([
              { key: 'flow', label: 'Arus Kas' },
              { key: 'goals', label: 'Nabung' },
              { key: 'activity', label: 'Aktivitas' },
              { key: 'tasks', label: 'Tugas' },
            ] as const).map(seg => {
              const on = activeSegment === seg.key;
              return (
                <TouchableOpacity key={seg.key} style={[styles.segChip, on && styles.segChipOn]} onPress={() => setActiveSegment(seg.key)} activeOpacity={0.8}>
                  <Text style={[styles.segChipText, on && styles.segChipTextOn]}>{seg.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeSegment === 'flow' && (
            isLoading ? <Skeleton width="100%" height={200} /> : <CashflowChart transactions={allTransactions} />
          )}

          {activeSegment === 'goals' && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: theme.spacing.lg }}>
              {savingGoals.length === 0 && !isLoading && (
                <Text style={styles.emptyText}>Belum ada target nabung.</Text>
              )}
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
                        <View style={[styles.progressBarFill, { width: `${progress * 100}%`, backgroundColor: isComplete ? colors.GREEN : colors.VIOLET }]} />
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
          )}

          {activeSegment === 'activity' && (
            <>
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
                    <Text style={styles.emptyText}>Belum ada aktivitas.</Text>
                  ) : (
                    <>
                      {recentActivities.map((activity, index) => {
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
                      })}
                      <TouchableOpacity onPress={() => router.push('/finance/history' as any)} style={{ alignSelf: 'center', paddingTop: theme.spacing.sm }}>
                        <Text style={{ color: colors.GRAY, fontSize: 12, fontWeight: '600' }}>Lihat Semua</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </GlassCard>
              )}
            </>
          )}

          {activeSegment === 'tasks' && (
            <GlassCard style={styles.tasksCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
                <TouchableOpacity onPress={openNewTaskModal} style={{ padding: 4, backgroundColor: 'rgba(245,240,220,0.08)', borderRadius: 8 }}>
                  <Plus color={colors.TEXT_PRIMARY} size={20} />
                </TouchableOpacity>
              </View>

              {isLoading ? (
                <View style={{ marginTop: 12 }}>
                  <Skeleton width="100%" height={60} style={{ marginBottom: 10, borderRadius: 16 }} />
                  <Skeleton width="100%" height={60} style={{ borderRadius: 16 }} />
                </View>
              ) : (
                <View style={{ marginTop: 12 }}>
                  {tasks.length === 0 && (
                    <Text style={{ color: colors.TEXT_TERTIARY, textAlign: 'center', marginVertical: 20 }}>Belum ada tugas.</Text>
                  )}
                  {tasks.map((task) => (
                    <TouchableOpacity
                      key={task.id}
                      style={[styles.taskItemCard, task.is_completed && { backgroundColor: 'rgba(212, 232, 74, 0.06)' }]}
                      onPress={() => openEditTaskModal(task)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.taskContent}>
                        <TouchableOpacity
                          onPress={(e) => { e.stopPropagation(); toggleTask(task.id, task.is_completed); }}
                          hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                          style={{ marginRight: 12 }}
                        >
                          {task.is_completed ? (
                            <CheckCircle2 color={colors.GREEN} size={24} />
                          ) : (
                            <Circle color={colors.TEXT_SECONDARY} size={24} />
                          )}
                        </TouchableOpacity>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.taskText, task.is_completed && styles.taskTextDone, { marginLeft: 0 }]}>
                            {task.title}
                          </Text>
                          {(() => {
                            const hasDue = task.due_date;
                            if (!hasDue) return null;

                            const dueStr = `${task.due_date}T${task.due_time ?? '09:00'}:00`;
                            const expireDate = new Date(dueStr);
                            const isExpired = expireDate.getTime() < new Date().getTime() && !task.is_completed;

                            const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
                            const dayName = days[expireDate.getDay()];
                            const formattedDate = `${dayName}, ${task.due_time ?? '-'}`;

                            let priorityColor: string = colors.TEXT_TERTIARY;
                            if (task.priority === 'urgent') priorityColor = colors.RED;
                            else if (task.priority === 'high') priorityColor = colors.AMBER;
                            else if (task.priority === 'low') priorityColor = colors.GRAY;

                            return (
                              <View style={[styles.taskPopup, { marginLeft: 0, flexDirection: 'row', alignItems: 'center' }]}>
                                <View style={[styles.badgeBase, isExpired ? styles.badgeExpired : styles.badgeNormal]}>
                                  <Text style={[styles.badgeText, isExpired ? styles.badgeTextExpired : styles.badgeTextNormal]}>
                                    {isExpired ? 'Lewat Waktu' : formattedDate}
                                  </Text>
                                </View>
                                {task.priority && task.priority !== 'medium' && (
                                  <View style={{ marginLeft: 6, flexDirection: 'row', alignItems: 'center' }}>
                                    <Flag color={priorityColor} size={12} style={{ marginRight: 2 }} />
                                    <Text style={{ fontSize: 10, color: priorityColor, textTransform: 'uppercase', fontWeight: 'bold' }}>
                                      {task.priority}
                                    </Text>
                                  </View>
                                )}
                                {task.repeat_type && task.repeat_type !== 'none' && (
                                  <View style={{ marginLeft: 6 }}>
                                    <Repeat color={colors.TEXT_SECONDARY} size={12} />
                                  </View>
                                )}
                              </View>
                            );
                          })()}
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </GlassCard>
          )}
        </View>

        {/* Padding for BottomNav */}
        <View style={{ height: 100 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* FAB orbit — ring tapered lime→violet, isi gelap; aksi paling sering = tugas cepat.
          ponytail: kalau mau multi-aksi (transaksi/nabung), ganti jadi bottom-sheet menu (styles bottomSheet* masih ada). */}
      <TouchableOpacity
        style={styles.fabWrap}
        activeOpacity={0.85}
        onPress={openNewTaskModal}
      >
        <LinearGradient
          colors={['#D4E84A', '#9B8FD4']}
          start={{ x: 0, y: 1 }}
          end={{ x: 1, y: 0 }}
          style={styles.fabRing}
        >
          <View style={styles.fabCore}>
            <Plus color="#D4E84A" size={26} />
          </View>
        </LinearGradient>
      </TouchableOpacity>


      {/* Target Modal */}
      <Modal
        visible={isTargetModalVisible}
        transparent={true}
        animationType="none"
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
        animationType="none"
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
        animationType="none"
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
        animationType="none"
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
      {/* Task Form Modal */}
      <Modal
        visible={isTaskModalVisible}
        transparent={true}
        animationType="none"
        onRequestClose={() => setIsTaskModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView 
            behavior={Platform.OS === 'ios' ? 'padding' : undefined} 
            style={styles.modalContent}
          >
            <View style={{ padding: 20 }}>
              <Text style={styles.modalTitle}>Tugas Baru (Quick Add)</Text>
              
              <Text style={[styles.modalSubtitle, { textAlign: 'left' }]}>Judul Tugas *</Text>
              <TextInput
                style={styles.modalInput}
                value={newTaskText}
                onChangeText={setNewTaskText}
                placeholder="Masukkan judul tugas..."
                placeholderTextColor={colors.TEXT_TERTIARY}
                autoFocus
              />

              <Text style={[styles.modalSubtitle, { textAlign: 'left', marginTop: 10 }]}>Tanggal Tenggat (Opsional)</Text>
              <TouchableOpacity 
                style={[styles.modalInput, { flexDirection: 'row', alignItems: 'center' }]} 
                onPress={() => setShowTaskDatePicker(true)}
              >
                <Calendar color={taskDueDate ? colors.TEXT_PRIMARY : colors.TEXT_TERTIARY} size={16} />
                <Text style={{ color: taskDueDate ? colors.TEXT_PRIMARY : colors.TEXT_TERTIARY, marginLeft: 8, fontSize: 14 }}>
                  {taskDueDate ? taskDueDate.toISOString().split('T')[0] : 'Pilih Tanggal...'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={{ marginTop: 15, alignSelf: 'flex-start', paddingVertical: 8 }}
                onPress={openFullEditorFromQuickAdd}
              >
                <Text style={{ color: colors.TEXT_PRIMARY, fontWeight: '600', textDecorationLine: 'underline' }}>Buka Editor Penuh</Text>
              </TouchableOpacity>

              <View style={[styles.modalButtons, { marginTop: theme.spacing.xl }]}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnCancel]}
                  onPress={() => setIsTaskModalVisible(false)}
                >
                  <Text style={styles.modalBtnTextCancel}>Batal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnSave]}
                  onPress={quickSaveTaskForm}
                >
                  <Text style={styles.modalBtnTextSave}>Simpan Cepat</Text>
                </TouchableOpacity>
              </View>
            </View>

            {showTaskDatePicker && (
              <DateTimePicker
                value={taskDueDate || new Date()}
                mode="date"
                display="default"
                themeVariant="dark"
                onChange={(event, selectedDate) => {
                  setShowTaskDatePicker(false);
                  if (event.type === 'set' && selectedDate) {
                    setTaskDueDate(selectedDate);
                  }
                }}
              />
            )}



          </KeyboardAvoidingView>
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
    paddingBottom: 220, // table nav + FAB + breathing — semua konten kelar baik sebelum lapisan nav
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
  logoSquircle: {
    width: 44,
    height: 44,
    borderRadius: 13, // squircle ~22% radius ngikut mark
    backgroundColor: colors.CARD,
    borderWidth: 1,
    borderColor: colors.BORDER,
    justifyContent: 'center',
    alignItems: 'center',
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
    backgroundColor: colors.CARD,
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
  grainTile: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.05,
  },
  orbitZone: {
    alignItems: 'center',
    paddingTop: theme.spacing.lg,
  },
  orbitCenter: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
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
  heroTargetNote: {
    color: colors.TEXT_TERTIARY,
    fontSize: theme.fontSize.xs,
    marginTop: 6,
  },
  heroBalance: {
    fontSize: 44,
    fontFamily: theme.fonts.displayBold,
    color: colors.GREEN,
    marginTop: 4,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  heroStatsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.BORDER,
    paddingTop: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.lg,
  },
  segTrack: {
    flexDirection: 'row',
    backgroundColor: colors.CARD,
    borderWidth: 1,
    borderColor: colors.BORDER,
    borderRadius: 16,
    padding: 4,
    marginBottom: theme.spacing.md,
  },
  segChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    alignItems: 'center',
  },
  segChipOn: {
    backgroundColor: colors.GREEN,
  },
  segChipText: {
    color: colors.TEXT_SECONDARY,
    fontSize: theme.fontSize.sm,
    fontWeight: '600',
  },
  segChipTextOn: {
    color: colors.BG, // label di atas lime wajib gelap (kontras 14,99:1)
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
    fontSize: theme.fontSize.md,
    fontFamily: theme.fonts.displayMedium,
    fontVariant: ['tabular-nums'],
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
    fontFamily: theme.fonts.displaySemiBold,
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
    fontSize: theme.fontSize.md,
    fontFamily: theme.fonts.displayMedium,
    fontVariant: ['tabular-nums'],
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
    fontFamily: theme.fonts.displaySemiBold,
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
    backgroundColor: colors.CARD,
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
    backgroundColor: 'rgba(245, 240, 220, 0.05)',
    borderColor: colors.BORDER,
  },
  badgeExpired: {
    backgroundColor: colors.RED_WASH,
    borderColor: 'rgba(206, 138, 144, 0.35)',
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
    backgroundColor: 'rgba(245, 240, 220, 0.05)',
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
    backgroundColor: colors.OVERLAY,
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
    fontVariant: ['tabular-nums'],
    marginBottom: theme.spacing.md,
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: 'rgba(245, 240, 220, 0.10)',
    borderRadius: 3,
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
    fontSize: theme.fontSize.md,
    fontFamily: theme.fonts.displaySemiBold,
    fontVariant: ['tabular-nums'],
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
  fabWrap: {
    position: 'absolute',
    bottom: 110,
    right: 24,
    shadowColor: '#D4E84A',
    shadowOffset: { width: 0, height: 0 }, // glow lime radial, satu-satunya glow layar ini
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 10,
    zIndex: 50,
  },
  fabRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    padding: 2.5, // ketebalan ring tapered
    justifyContent: 'center',
    alignItems: 'center',
  },
  fabCore: {
    width: 55,
    height: 55,
    borderRadius: 28,
    backgroundColor: colors.BG,
    justifyContent: 'center',
    alignItems: 'center',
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

