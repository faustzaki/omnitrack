// src/modules/finance/SavingGoalForm.tsx
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import * as Haptics from 'expo-haptics';
import { Banknote, Calendar, FileText, Target, Type } from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { toast } from '../../lib/toast';
import { MotiPressable } from 'moti/interactions';
import { insertSavingGoal, insertSavingRecord } from '../../services/localDb';
import { GlassCard } from '../shared/GlassCard';
import { MetallicGradient } from '../shared/MetallicGradient';
import { ConfirmModal } from '../shared/ConfirmModal';
import { syncSavingReminders, notifySavingGoalCreated } from '../../services/notificationService';

const formatRupiah = (val: number | string) => {
  if (!val && val !== 0) return '';
  const numStr = val.toString().replace(/\D/g, '');
  return numStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

const parseRupiah = (val: string) => {
  return Number(val.replace(/\D/g, '')) || 0;
};

const formSchema = z.object({
  title: z.string().min(1, 'Judul wajib diisi').max(40, 'Maks 40 karakter'),
  initial_amount: z.number().min(0, 'Minimal 0'),
  target_amount: z.number().min(1, 'Target wajib diisi').max(5000000000, 'Maks 5 Miliar'),
  source: z.string().min(1, 'Sumber dana wajib diisi'),
  custom_source: z.string().optional(),
  target_date: z.string().optional(),
  frequency: z.enum(['Harian', 'Mingguan', 'Bulanan', 'Tidak Ada']),
  note: z.string().max(150, 'Maks 150 karakter').optional(),
}).superRefine((data, ctx) => {
  if (data.source === 'Custom') {
    if (!data.custom_source || data.custom_source.trim() === '') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Sumber custom wajib diisi',
        path: ['custom_source'],
      });
    }
  }
  if (data.initial_amount > data.target_amount) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Tabungan awal tidak boleh lebih dari target nominal',
      path: ['initial_amount'],
    });
  }
});

type FormData = z.infer<typeof formSchema>;

const SOURCES = ['Cash', 'Bank', 'E-wallet', 'Custom'];
const FREQUENCIES = ['Harian', 'Mingguan', 'Bulanan', 'Tidak Ada'];

export const SavingGoalForm = () => {
  const { control, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: '',
      initial_amount: 0,
      target_amount: 0,
      source: 'Cash',
      custom_source: '',
      target_date: '',
      frequency: 'Mingguan',
      note: '',
    },
  });

  const selectedSource = watch('source');
  const selectedFreq = watch('frequency');

  const [submitting, setSubmitting] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [isConfirmVisible, setConfirmVisible] = useState(false);
  const [pendingData, setPendingData] = useState<FormData | null>(null);

  const onSubmit = async (data: FormData) => {
    if (submitting) return;
    setPendingData(data);
    setConfirmVisible(true);
  };

  const handleConfirm = async () => {
    if (!pendingData) return;
    setConfirmVisible(false);
    setSubmitting(true);
    try {
      let finalSource = pendingData.source;
      if (pendingData.source === 'Custom') {
        finalSource = pendingData.custom_source?.trim() || 'Custom';
      }

      const goalId = Date.now().toString();

      await insertSavingGoal({
        id: goalId,
        user_id: 'default-user',
        title: pendingData.title,
        target_amount: pendingData.target_amount,
        source: finalSource,
        target_date: pendingData.target_date || null,
        frequency: pendingData.frequency !== 'Tidak Ada' ? pendingData.frequency : null,
        notes: pendingData.note || null,
      });

      if (pendingData.initial_amount > 0) {
        await insertSavingRecord({
          id: (Date.now() + 1).toString(),
          user_id: 'default-user',
          saving_goal_id: goalId,
          amount: pendingData.initial_amount,
          date: new Date().toISOString().substring(0, 10),
        });
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success('Berhasil! Target tabungan disimpan.');
      
      // Trigger instant push notification confirmation
      notifySavingGoalCreated(pendingData.title, pendingData.frequency);

      reset();
      setPendingData(null);
      // Sync notifications to schedule the new alarm if it has a frequency
      syncSavingReminders();
    } catch (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const reason = error instanceof Error ? error.message : 'Gagal menyimpan target tabungan.';
      toast.error('Gagal! ' + reason);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GlassCard className="mb-6 border-accent-gray/30">
      <Text className="text-lg font-semibold tracking-tight text-primary mb-4">Buat Target Tabungan</Text>

      {/* Title */}
      <View className="mb-4">
        <Text className="text-sm text-secondary mb-1">Judul Tabungan</Text>
        <View className="flex-row items-center border-b border-glass-border py-2">
          <Type color="#888" size={20} />
          <Controller
            control={control}
            name="title"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                className="flex-1 text-base text-primary pl-3 py-2"
                onBlur={onBlur}
                onChangeText={onChange}
                value={value ?? ''}
                placeholder="Contoh: Beli Motor, Dana Darurat"
                placeholderTextColor="#666"
                maxLength={40}
              />
            )}
          />
        </View>
        {errors.title && <Text className="text-xs text-accent-red mt-1">{errors.title.message}</Text>}
      </View>

      {/* Target Amount */}
      <View className="mb-4">
        <Text className="text-sm text-secondary mb-1">Target Nominal (Rp)</Text>
        <View className="flex-row items-center border-b border-glass-border py-2">
          <Target color="#E4E4E7" size={20} />
          <Controller
            control={control}
            name="target_amount"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                className="flex-1 text-base text-primary pl-3 py-2"
                keyboardType="numeric"
                onBlur={onBlur}
                onChangeText={(text) => onChange(parseRupiah(text))}
                value={value ? formatRupiah(value) : ''}
                placeholder="0"
                placeholderTextColor="#666"
              />
            )}
          />
        </View>
        {errors.target_amount && <Text className="text-xs text-accent-red mt-1">{errors.target_amount.message}</Text>}
      </View>

      {/* Initial Amount */}
      <View className="mb-4">
        <Text className="text-sm text-secondary mb-1">Tabungan Awal (Rp)</Text>
        <View className="flex-row items-center border-b border-glass-border py-2">
          <Banknote color="#00E676" size={20} />
          <Controller
            control={control}
            name="initial_amount"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                className="flex-1 text-base text-primary pl-3 py-2"
                keyboardType="numeric"
                onBlur={onBlur}
                onChangeText={(text) => onChange(parseRupiah(text))}
                value={value !== undefined ? formatRupiah(value) : ''}
                placeholder="0"
                placeholderTextColor="#666"
              />
            )}
          />
        </View>
        <Text className="text-[10px] text-muted mt-1">Akan memotong Net Balance</Text>
        {errors.initial_amount && <Text className="text-xs text-accent-red mt-1">{errors.initial_amount.message}</Text>}
      </View>

      {/* Source Picker */}
      <View className="mb-4">
        <Text className="text-sm text-secondary mb-2">Sumber Dana</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
          {SOURCES.map((src) => (
            <TouchableOpacity
              key={src}
              className={`px-4 py-2 rounded-full border mr-2 ${selectedSource === src ? 'border-accent-gray bg-accent-gray/10' : 'border-glass-border bg-glass'}`}
              onPress={() => {
                setValue('source', src);
                if (src !== 'Custom') {
                  setValue('custom_source', '');
                }
              }}
            >
              <Text className={`text-sm ${selectedSource === src ? 'text-primary font-semibold' : 'text-muted'}`}>{src}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        {errors.source && <Text className="text-xs text-accent-red mt-1">{errors.source.message}</Text>}

        {selectedSource === 'Custom' && (
          <Animated.View layout={LinearTransition} className="mt-3 border-b border-glass-border py-2">
            <Controller
              control={control}
              name="custom_source"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  className="text-base text-primary"
                  onBlur={onBlur}
                  onChangeText={onChange}
                  value={value ?? ''}
                  placeholder="Nama sumber dana..."
                  placeholderTextColor="#666"
                />
              )}
            />
            {errors.custom_source && <Text className="text-xs text-accent-red mt-1">{errors.custom_source.message}</Text>}
          </Animated.View>
        )}
      </View>

      {/* Frequency */}
      <View className="mb-4">
        <Text className="text-sm text-secondary mb-2">Frekuensi Menabung</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
          {FREQUENCIES.map((freq) => (
              <TouchableOpacity
              key={freq}
              className={`px-4 py-2 rounded-full border mr-2 ${selectedFreq === freq ? 'border-accent-gray bg-accent-gray/10' : 'border-glass-border bg-glass'}`}
              onPress={() => {
                setValue('frequency', freq as any);
              }}
            >
              <Text className={`text-sm ${selectedFreq === freq ? 'text-primary font-semibold' : 'text-muted'}`}>{freq}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        {errors.frequency && <Text className="text-xs text-accent-red mt-1">{errors.frequency.message}</Text>}
      </View>

      {/* Date */}
      <View className="mb-4">
        <Text className="text-sm text-secondary mb-1">Target Waktu (Opsional)</Text>
        <TouchableOpacity 
          className="flex-row items-center border-b border-glass-border py-2"
          onPress={() => setShowDatePicker(true)}
          activeOpacity={0.7}
        >
          <Calendar color="#888" size={20} />
          <Controller
            control={control}
            name="target_date"
            render={({ field: { value } }) => (
              <Text className={`flex-1 text-base pl-3 py-2 ${value ? 'text-primary' : 'text-muted'}`}>
                {value || 'Pilih Tanggal'}
              </Text>
            )}
          />
        </TouchableOpacity>
        {errors.target_date && <Text className="text-xs text-accent-red mt-1">{errors.target_date.message}</Text>}
      </View>

      {showDatePicker && (
        <DateTimePicker
          value={watch('target_date') ? new Date(watch('target_date')!) : new Date()}
          mode="date"
          display="default"
          themeVariant="dark"
          onChange={(_, selectedDate) => {
            setShowDatePicker(false);
            if (selectedDate) {
              setValue('target_date', selectedDate.toISOString().substring(0, 10));
            }
          }}
        />
      )}

      {/* Note */}
      <View className="mb-4">
        <Text className="text-sm text-secondary mb-1">Catatan (Opsional)</Text>
        <View className="flex-row items-center border-b border-glass-border py-2">
          <FileText color="#888" size={20} />
          <Controller
            control={control}
            name="note"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                className="flex-1 text-base text-primary pl-3 py-2"
                onBlur={onBlur}
                onChangeText={onChange}
                value={value ?? ''}
                placeholder="Catatan..."
                placeholderTextColor="#666"
                maxLength={150}
              />
            )}
          />
        </View>
        {errors.note && <Text className="text-xs text-accent-red mt-1">{errors.note.message}</Text>}
      </View>

      <MotiPressable
        onPress={handleSubmit(onSubmit)}
        disabled={submitting}
        style={[{ marginTop: 8, borderRadius: 12, overflow: 'hidden' }, submitting && { opacity: 0.6 }]}
        animate={({ pressed }) => { 'worklet'; return { scale: pressed && !submitting ? 0.95 : 1 }; }}
        transition={{ type: 'timing', duration: 150 }}
      >
        <MetallicGradient className="py-3 items-center justify-center min-h-[50px]">
          {submitting ? (
            <ActivityIndicator size="small" color="#050505" />
          ) : (
            <Text className="text-background font-semibold tracking-tight text-base">Simpan Target</Text>
          )}
        </MetallicGradient>
      </MotiPressable>

      <ConfirmModal 
        visible={isConfirmVisible}
        title="Simpan Target?"
        subtitle="Apakah Anda yakin ingin menyimpan target tabungan ini?"
        icon="info"
        onConfirm={handleConfirm}
        onCancel={() => {
          setConfirmVisible(false);
          setPendingData(null);
        }}
      />
    </GlassCard>
  );
};
