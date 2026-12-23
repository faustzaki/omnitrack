import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Calendar, Clock, ChevronDown, ChevronUp } from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';

import { toast } from '../../src/lib/toast';
import { getTasksByUser, insertTask, updateTaskDetails, deleteTask } from '../../src/services/localDb';
import { scheduleTaskAlarm, cancelTaskAlarm, notifyTaskCreated } from '../../src/services/notificationService';
import type { TaskRow, TaskPriority, TaskReminderType, TaskRepeatType } from '../../src/types';
import theme, { useThemeColors } from '../../src/constants/theme';

const pad = (n: number) => n.toString().padStart(2, '0');

export default function TaskEditorScreen() {
  const colors = useThemeColors();
  const styles = getStyles(colors);
  const router = useRouter();
  const params = useLocalSearchParams();
  
  const mode = params.mode === 'edit' ? 'edit' : 'create';
  const taskId = params.id as string | undefined;

  const [title, setTitle] = useState(mode === 'create' ? (params.title as string || '') : '');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState<Date | null>(mode === 'create' && params.dueDate ? new Date(`${params.dueDate}T00:00:00`) : null);
  const [dueTime, setDueTime] = useState<Date | null>(null);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [reminderType, setReminderType] = useState<TaskReminderType>('none');
  const [repeatType, setRepeatType] = useState<TaskRepeatType>('none');
  const [repeatCustom, setRepeatCustom] = useState('');
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  const [isLoaded, setIsLoaded] = useState(mode === 'create');
  const [existingTask, setExistingTask] = useState<TaskRow | null>(null);

  useEffect(() => {
    if (mode === 'edit' && taskId) {
      getTasksByUser('default-user').then(tasks => {
        const task = tasks.find(t => t.id === taskId);
        if (task) {
          setExistingTask(task);
          setTitle(task.title);
          setNotes(task.notes || '');
          setDueDate(task.due_date ? new Date(`${task.due_date}T00:00:00`) : null);
          setDueTime(task.due_time ? new Date(`1970-01-01T${task.due_time}:00`) : null);
          setPriority(task.priority || 'medium');
          setReminderType(task.reminder_type || 'none');
          setRepeatType(task.repeat_type || 'none');
          setRepeatCustom(task.repeat_custom_config || '');
        } else {
          toast.error('Tugas tidak ditemukan');
          router.back();
        }
        setIsLoaded(true);
      });
    }
  }, [mode, taskId]);

  const handleSave = async () => {
    if (!title.trim()) {
      toast.error('Judul tugas wajib diisi.');
      return;
    }
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    const dueDateStr = dueDate ? dueDate.toISOString().split('T')[0] : null;
    const dueTimeStr = dueTime ? pad(dueTime.getHours()) + ':' + pad(dueTime.getMinutes()) : null;

    if (mode === 'edit' && taskId && existingTask) {
      const updatedDetails = {
        title: title.trim(),
        notes: notes.trim(),
        due_date: dueDateStr,
        due_time: dueTimeStr,
        priority,
        reminder_type: reminderType,
        repeat_type: repeatType,
        repeat_custom_config: repeatCustom || null,
        expires_at: null,
        reminder_advance: null
      };
      
      try {
        await updateTaskDetails(taskId, updatedDetails);
        toast.success('Tugas diperbarui');
        
        cancelTaskAlarm(taskId);
        if (!existingTask.is_completed) {
          const newTaskObj = { ...existingTask, ...updatedDetails };
          scheduleTaskAlarm(newTaskObj as TaskRow);
        }
        router.back();
      } catch (error) {
        console.error('Failed to update task:', error);
        toast.error('Gagal memperbarui tugas');
      }
    } else {
      const newId = Date.now().toString();
      const payload = {
        id: newId,
        user_id: 'default-user',
        title: title.trim(),
        is_completed: false,
        notes: notes.trim(),
        due_date: dueDateStr,
        due_time: dueTimeStr,
        priority,
        reminder_type: reminderType,
        repeat_type: repeatType,
        repeat_custom_config: repeatCustom || null,
        expires_at: null,
        reminder_advance: null,
        completed_at: null,
        series_id: newId, // First of its series
        source_task_id: null
      };

      try {
        await insertTask(payload as any);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        toast.success('Tugas ditambahkan');
        
        if (priority === 'urgent' || priority === 'high') {
           // notifyTaskCreated(payload.title, ...);
        }

        scheduleTaskAlarm(payload as TaskRow);
        router.back();
      } catch (error) {
        console.error('Failed to save task:', error);
        toast.error('Gagal menambahkan tugas');
      }
    }
  };

  const handleDelete = async () => {
    if (!taskId) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await deleteTask(taskId);
      cancelTaskAlarm(taskId);
      toast.success('Tugas dihapus');
      router.back();
    } catch (error) {
      console.error('Failed to delete task:', error);
      toast.error('Gagal menghapus tugas');
    }
  };

  if (!isLoaded) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.TEXT_PRIMARY} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined} 
        style={{ flex: 1 }}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft color={colors.TEXT_PRIMARY} size={24} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{mode === 'create' ? 'Tugas Baru' : 'Edit Tugas'}</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}>
          
          <Text style={styles.label}>Judul Tugas *</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="Masukkan judul tugas..."
            placeholderTextColor={colors.TEXT_TERTIARY}
            autoFocus={mode === 'create'}
          />

          <Text style={styles.label}>Deskripsi / Catatan (Opsional)</Text>
          <TextInput
            style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Tambahkan detail..."
            placeholderTextColor={colors.TEXT_TERTIARY}
            multiline
          />

          <View style={styles.row}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={styles.label}>Tanggal Tenggat</Text>
              <TouchableOpacity 
                style={[styles.input, styles.rowCenter]} 
                onPress={() => setShowDatePicker(true)}
              >
                <Calendar color={dueDate ? colors.TEXT_PRIMARY : colors.TEXT_TERTIARY} size={18} />
                <Text style={{ color: dueDate ? colors.TEXT_PRIMARY : colors.TEXT_TERTIARY, marginLeft: 8, fontSize: 14 }}>
                  {dueDate ? dueDate.toISOString().split('T')[0] : 'Pilih'}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={styles.label}>Jam Tenggat</Text>
              <TouchableOpacity 
                style={[styles.input, styles.rowCenter]} 
                onPress={() => {
                  if (!dueDate) toast.error('Pilih tanggal dulu');
                  else setShowTimePicker(true);
                }}
              >
                <Clock color={dueTime ? colors.TEXT_PRIMARY : colors.TEXT_TERTIARY} size={18} />
                <Text style={{ color: dueTime ? colors.TEXT_PRIMARY : colors.TEXT_TERTIARY, marginLeft: 8, fontSize: 14 }}>
                  {dueTime ? `${pad(dueTime.getHours())}:${pad(dueTime.getMinutes())}` : 'Pilih'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.label}>Pengingat (Reminder)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: theme.spacing.lg }}>
            {[
              { label: 'Off', value: 'none' },
              { label: 'Saat Tenggat', value: 'at_due' },
              { label: '10m', value: '10m' },
              { label: '30m', value: '30m' },
              { label: '1 Jam', value: '1h' },
              { label: '1 Hari', value: '1d' }
            ].map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={[
                  styles.chip,
                  reminderType === opt.value && styles.chipActive
                ]}
                onPress={() => setReminderType(opt.value as TaskReminderType)}
              >
                <Text style={[styles.chipText, reminderType === opt.value && styles.chipTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.label}>Prioritas</Text>
          <View style={[styles.row, { marginBottom: theme.spacing.xl }]}>
            {[
              { label: 'Low', value: 'low', c: colors.GRAY },
              { label: 'Medium', value: 'medium', c: colors.TEXT_SECONDARY },
              { label: 'High', value: 'high', c: colors.AMBER },
              { label: 'Urgent', value: 'urgent', c: colors.RED }
            ].map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={[
                  styles.priorityBox,
                  priority === opt.value && { borderColor: opt.c, backgroundColor: `${opt.c}20` }
                ]}
                onPress={() => setPriority(opt.value as TaskPriority)}
              >
                <Text style={[styles.priorityText, priority === opt.value ? { color: opt.c } : {}]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* ADVANCED ACCORDION */}
          <TouchableOpacity 
            style={styles.accordionHeader}
            onPress={() => setIsAdvancedOpen(!isAdvancedOpen)}
            activeOpacity={0.7}
          >
            <Text style={styles.accordionTitle}>Pengaturan Lanjutan (Repeat)</Text>
            {isAdvancedOpen ? <ChevronUp color={colors.TEXT_PRIMARY} size={20} /> : <ChevronDown color={colors.TEXT_PRIMARY} size={20} />}
          </TouchableOpacity>

          {isAdvancedOpen && (
            <View style={styles.accordionContent}>
              <Text style={styles.label}>Pengulangan (Repeat)</Text>
              <View style={[styles.row, { flexWrap: 'wrap' }]}>
                {[
                  { label: 'Off', value: 'none' },
                  { label: 'Harian', value: 'daily' },
                  { label: 'Mingguan', value: 'weekly' },
                  { label: 'Bulanan', value: 'monthly' },
                  { label: 'Tahunan', value: 'yearly' },
                  { label: 'Custom', value: 'custom' }
                ].map((opt) => (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.chip,
                      { marginBottom: 8, marginRight: 8 },
                      repeatType === opt.value && styles.chipActive
                    ]}
                    onPress={() => setRepeatType(opt.value as TaskRepeatType)}
                  >
                    <Text style={[styles.chipText, repeatType === opt.value && styles.chipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          <View style={{ flexDirection: 'row', marginTop: theme.spacing.xl, gap: 12 }}>
            {mode === 'edit' && (
              <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete}>
                <Text style={styles.deleteBtnText}>Hapus</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <Text style={styles.saveBtnText}>Simpan Tugas</Text>
            </TouchableOpacity>
          </View>
          <View style={{ height: 40 }} />
        </ScrollView>

        {showDatePicker && (
          <DateTimePicker
            value={dueDate || new Date()}
            mode="date"
            display="default"
            themeVariant="dark"
            onChange={(event, selectedDate) => {
              setShowDatePicker(false);
              if (event.type === 'set' && selectedDate) {
                setDueDate(selectedDate);
              }
            }}
          />
        )}

        {showTimePicker && (
          <DateTimePicker
            value={dueTime || new Date()}
            mode="time"
            display="default"
            themeVariant="dark"
            onChange={(event, selectedTime) => {
              setShowTimePicker(false);
              if (event.type === 'set' && selectedTime) {
                setDueTime(selectedTime);
              }
            }}
          />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const getStyles = (colors: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.BG,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.BORDER,
  },
  backBtn: {
    padding: 8,
    marginLeft: -8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.TEXT_PRIMARY,
  },
  scrollContent: {
    padding: theme.spacing.lg,
  },
  label: {
    fontSize: 14,
    color: colors.TEXT_SECONDARY,
    marginBottom: 8,
    marginTop: theme.spacing.md,
    fontWeight: '500',
  },
  input: {
    backgroundColor: colors.CARD,
    borderWidth: 1,
    borderColor: colors.BORDER,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: colors.TEXT_PRIMARY,
    fontSize: 16,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginRight: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.BORDER,
    backgroundColor: 'transparent',
  },
  chipActive: {
    borderColor: colors.TEXT_PRIMARY,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  chipText: {
    color: colors.TEXT_SECONDARY,
    fontSize: 14,
    fontWeight: '500',
  },
  chipTextActive: {
    color: colors.TEXT_PRIMARY,
  },
  priorityBox: {
    flex: 1,
    paddingVertical: 10,
    marginHorizontal: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.BORDER,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  priorityText: {
    color: colors.TEXT_SECONDARY,
    fontSize: 12,
    fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.BORDER,
    marginTop: theme.spacing.md,
  },
  accordionTitle: {
    color: colors.TEXT_PRIMARY,
    fontWeight: 'bold',
    fontSize: 16,
  },
  accordionContent: {
    paddingVertical: 12,
  },
  saveBtn: {
    flex: 2,
    backgroundColor: colors.TEXT_PRIMARY,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  saveBtnText: {
    color: colors.BG,
    fontSize: 16,
    fontWeight: 'bold',
  },
  deleteBtn: {
    flex: 1,
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.3)',
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  deleteBtnText: {
    color: colors.RED,
    fontSize: 16,
    fontWeight: 'bold',
  },
});
