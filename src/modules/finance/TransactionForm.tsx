// src/modules/finance/TransactionForm.tsx
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import * as Haptics from 'expo-haptics';
import { Banknote, Calendar, FileText } from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { toast } from '../../lib/toast';
import { MotiPressable } from 'moti/interactions';
import { insertTransaction } from '../../services/localDb';
import { GlassCard } from '../shared/GlassCard';
import { MetallicGradient } from '../shared/MetallicGradient';
import { ConfirmModal } from '../shared/ConfirmModal';

const formatRupiah = (val: number | string) => {
  if (!val && val !== 0) return '';
  const numStr = val.toString().replace(/\D/g, '');
  return numStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

const parseRupiah = (val: string) => {
  return Number(val.replace(/\D/g, '')) || 0;
};

const formSchema = z.object({
  type: z.enum(['income', 'expense']),
  amount: z.number().min(1, 'Min 1').max(1000000000, 'Max 1 Miliar'),
  category: z.string().min(1, 'Wajib diisi'),
  custom_category: z.string().max(30, 'Maks 30 karakter').optional(),
  note: z.string().max(150, 'Maks 150 karakter').optional(),
  date: z.string().min(10, 'Format YYYY-MM-DD'),
}).superRefine((data, ctx) => {
  if (data.type === 'expense' && data.category === 'Lainnya') {
    if (!data.custom_category || data.custom_category.trim() === '') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Kategori custom wajib diisi',
        path: ['custom_category'],
      });
    }
  }
});

type FormData = z.infer<typeof formSchema>;

const CATEGORIES = ['Makanan', 'Transport', 'Kuliah', 'Hiburan', 'Lainnya'];

export const TransactionForm = ({ onSuccess }: { onSuccess?: () => void }) => {
  const { control, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      type: 'expense',
      amount: 0,
      category: 'Makanan',
      custom_category: '',
      note: '',
      date: new Date().toISOString().substring(0, 10),
    },
  });

  const selectedType = watch('type');
  const selectedCategory = watch('category');
  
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
      let finalCategory = pendingData.category;
      if (pendingData.type === 'income') {
        finalCategory = 'Pemasukan';
      } else if (pendingData.category === 'Lainnya') {
        finalCategory = pendingData.custom_category?.trim() || 'Lainnya';
      }

      await insertTransaction({
        id: Date.now().toString(),
        user_id: 'default-user',
        type: pendingData.type,
        amount: pendingData.amount,
        category: finalCategory,
        note: pendingData.note || null,
        date: pendingData.date,
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success('Berhasil! Transaksi berhasil disimpan.');
      reset({ ...pendingData, amount: 0, note: '', custom_category: '' });
      setPendingData(null);
      if (onSuccess) onSuccess();
    } catch (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const reason = error instanceof Error ? error.message : 'Gagal menyimpan transaksi.';
      toast.error('Gagal! ' + reason);
    } finally {
      setSubmitting(false);
    }
  };

  const activeColor = selectedType === 'income' ? '#00E676' : '#FF5252';

  return (
    <GlassCard className={`mb-6 border-[${activeColor}]`}>
      <Text className="text-lg font-semibold tracking-tight text-primary mb-4">Input Transaksi</Text>

      {/* Type Picker */}
      <Animated.View layout={LinearTransition} className="flex-row mb-4 p-1 bg-glass border border-glass-border rounded-xl">
        <TouchableOpacity
          className={`flex-1 py-2 items-center justify-center rounded-lg ${selectedType === 'income' ? 'bg-white/15 border border-white/20' : ''}`}
          onPress={() => setValue('type', 'income')}
        >
          <Text className={`font-medium text-sm ${selectedType === 'income' ? 'text-primary' : 'text-muted'}`}>
            Pemasukan
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          className={`flex-1 py-2 items-center justify-center rounded-lg ${selectedType === 'expense' ? 'bg-white/15 border border-white/20' : ''}`}
          onPress={() => setValue('type', 'expense')}
        >
          <Text className={`font-medium text-sm ${selectedType === 'expense' ? 'text-primary' : 'text-muted'}`}>
            Pengeluaran
          </Text>
        </TouchableOpacity>
      </Animated.View>
      {errors.type && <Text className="text-xs text-accent-red mt-1">{errors.type.message}</Text>}

      {/* Amount */}
      <View className="mb-4">
        <Text className="text-sm text-secondary mb-1">Jumlah (Rp)</Text>
        <View className="flex-row items-center border-b border-glass-border py-2">
          <Banknote color={activeColor} size={20} />
          <Controller
            control={control}
            name="amount"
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
        {errors.amount && <Text className="text-xs text-accent-red mt-1">{errors.amount.message}</Text>}
      </View>

      {/* Category Picker */}
      {selectedType === 'expense' && (
        <Animated.View layout={LinearTransition} className="mb-4">
          <Text className="text-sm text-secondary mb-2">Kategori</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
            {CATEGORIES.map((cat) => (
              <TouchableOpacity
                key={cat}
                className={`px-4 py-2 rounded-full border mr-2 ${selectedCategory === cat ? 'border-accent-gray bg-accent-gray/10' : 'border-glass-border bg-glass'}`}
                onPress={() => {
                  setValue('category', cat);
                  if (cat !== 'Lainnya') {
                    setValue('custom_category', '');
                  }
                }}
              >
                <Text className={`text-sm ${selectedCategory === cat ? 'text-primary font-semibold' : 'text-muted'}`}>{cat}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {errors.category && <Text className="text-xs text-accent-red mt-1">{errors.category.message}</Text>}

          {selectedCategory === 'Lainnya' && (
            <Animated.View layout={LinearTransition} className="mt-3 border-b border-glass-border py-2">
              <Controller
                control={control}
                name="custom_category"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    className="text-base text-primary"
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value ?? ''}
                    placeholder="Nama kategori..."
                    placeholderTextColor="#666"
                    maxLength={30}
                  />
                )}
              />
              {errors.custom_category && <Text className="text-xs text-accent-red mt-1">{errors.custom_category.message}</Text>}
            </Animated.View>
          )}
        </Animated.View>
      )}

      {/* Date */}
      <View className="mb-4">
        <Text className="text-sm text-secondary mb-1">Tanggal</Text>
        <TouchableOpacity 
          className="flex-row items-center border-b border-glass-border py-2"
          onPress={() => setShowDatePicker(true)}
          activeOpacity={0.7}
        >
          <Calendar color="#888" size={20} />
          <Controller
            control={control}
            name="date"
            render={({ field: { value } }) => (
              <Text className={`flex-1 text-base pl-3 py-2 ${value ? 'text-primary' : 'text-muted'}`}>
                {value || 'Pilih Tanggal'}
              </Text>
            )}
          />
        </TouchableOpacity>
        {errors.date && <Text className="text-xs text-accent-red mt-1">{errors.date.message}</Text>}
      </View>

      {showDatePicker && (
        <DateTimePicker
          value={watch('date') ? new Date(watch('date')) : new Date()}
          mode="date"
          display="default"
          themeVariant="dark"
          onChange={(_, selectedDate) => {
            setShowDatePicker(false);
            if (selectedDate) {
              setValue('date', selectedDate.toISOString().substring(0, 10));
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
            <Text className="text-background font-semibold tracking-tight text-base">Simpan Transaksi</Text>
          )}
        </MetallicGradient>
      </MotiPressable>

      <ConfirmModal 
        visible={isConfirmVisible}
        title="Simpan Transaksi?"
        subtitle="Apakah Anda yakin ingin menyimpan transaksi ini?"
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

