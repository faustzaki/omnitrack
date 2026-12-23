import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle, StyleProp } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useTheme } from '../../constants/theme';
import { groupDigits, localDate, parseDate, toNumber } from '../../lib/format';
import { useLayout } from '../../lib/layout';

export const NAV_SPACE = 110;

/** `wide`: layar memakai dua kolom, jadi boleh melebar kalau ruangnya cukup. */
export function Screen({ title, back, right, wide, maxWidth = 640, children }: { title: string; back?: boolean; right?: React.ReactNode; wide?: boolean; maxWidth?: number; children: React.ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { desktop, columns } = useLayout();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: desktop ? 32 : 16, paddingTop: insets.top + (desktop ? 24 : 12), paddingBottom: (desktop ? 32 : NAV_SPACE) + insets.bottom, gap: 12, width: '100%', maxWidth: wide && columns ? 1100 : maxWidth, alignSelf: 'center' }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
          {back && !desktop && (
            <Pressable accessibilityLabel="Kembali" hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
              <ChevronLeft color={c.text} size={26} />
            </Pressable>
          )}
          <Text style={{ flex: 1, color: c.text, fontSize: 24, fontFamily: 'Inter_Bold' }}>{title}</Text>
          {right}
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Dua kolom di layar lebar; di HP ditumpuk dengan urutan kiri lalu kanan. */
export function Columns({ left, right }: { left: React.ReactNode; right: React.ReactNode }) {
  const { columns } = useLayout();
  const column = columns ? { flex: 1, minWidth: 0, gap: 12 } : { gap: 12 };
  return (
    <View style={{ flexDirection: columns ? 'row' : 'column', alignItems: columns ? 'flex-start' : 'stretch', gap: 12 }}>
      <View style={column}>{left}</View>
      <View style={column}>{right}</View>
    </View>
  );
}

/** Daftar kartu: dua per baris di layar lebar. */
export function Grid({ children }: { children: React.ReactNode }) {
  const { columns } = useLayout();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 }}>
      {React.Children.map(children, (child) => child && <View style={{ width: columns ? '48.5%' : '100%' }}>{child}</View>)}
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return <View style={[{ backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 }, style]}>{children}</View>;
}

type TProps = { children: React.ReactNode; size?: number; muted?: boolean; bold?: boolean; color?: string; style?: object; numberOfLines?: number };
export function T({ children, size = 14, muted, bold, color, style, numberOfLines }: TProps) {
  const c = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ color: color ?? (muted ? c.muted : c.text), fontSize: size, fontFamily: bold ? 'Inter_SemiBold' : 'Inter' }, style]}>
      {children}
    </Text>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
}

export function Button({ label, onPress, variant = 'primary', icon, disabled, style }: { label: string; onPress: () => void; variant?: 'primary' | 'outline' | 'danger'; icon?: React.ReactNode; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const bg = variant === 'primary' ? c.primary : 'transparent';
  const fg = variant === 'primary' ? c.onPrimary : variant === 'danger' ? c.red : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 46, paddingHorizontal: 14, borderRadius: 12, backgroundColor: bg, borderWidth: variant === 'primary' ? 0 : 1, borderColor: variant === 'danger' ? c.red : c.border, opacity: disabled ? 0.5 : 1 }, style]}
    >
      {icon}
      <Text style={{ color: fg, fontFamily: 'Inter_SemiBold', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function Input({ label, ...props }: TextInputProps & { label?: string }) {
  const c = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label && <T size={12} muted>{label}</T>}
      <TextInput
        placeholderTextColor={c.muted}
        {...props}
        style={[{ minHeight: 46, borderWidth: 1, borderColor: c.border, borderRadius: 12, paddingHorizontal: 14, color: c.text, fontFamily: 'Inter', fontSize: 15, backgroundColor: c.bg }, props.style]}
      />
    </View>
  );
}

export function MoneyInput({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return <Input label={label} keyboardType="numeric" placeholder="0" value={groupDigits(value)} onChangeText={(s) => onChange(toNumber(s))} />;
}

export function Chips<V extends string>({ options, value, onChange }: { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="button" onPress={() => onChange(o.value)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primary : 'transparent' }}>
            <Text style={{ color: on ? c.onPrimary : c.muted, fontFamily: 'Inter_Medium', fontSize: 13 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const toOptions = (list: readonly string[]) => list.map((v) => ({ value: v, label: v }));

export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  if (Platform.OS === 'web') return <Input label={label} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" />;
  return (
    <View style={{ gap: 6 }}>
      <T size={12} muted>{label}</T>
      <Pressable onPress={() => setOpen(true)} style={{ minHeight: 46, justifyContent: 'center', borderWidth: 1, borderColor: c.border, borderRadius: 12, paddingHorizontal: 14 }}>
        <T size={15} muted={!value}>{value || 'Pilih tanggal'}</T>
      </Pressable>
      {open && (
        <DateTimePicker
          value={value ? parseDate(value) : new Date()}
          mode="date"
          themeVariant={c.dark ? 'dark' : 'light'}
          onChange={(_, d) => {
            setOpen(false);
            if (d) onChange(localDate(d));
          }}
        />
      )}
    </View>
  );
}

export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { desktop } = useLayout();
  // HP: lembar dari bawah. Desktop: dialog di tengah.
  return (
    <Modal visible={visible} transparent animationType={desktop ? 'fade' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: desktop ? 'center' : 'flex-end' }}>
        <Pressable accessibilityLabel="Tutup" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]} />
        <View style={[{ maxHeight: '85%', backgroundColor: c.card, borderTopLeftRadius: 24, borderTopRightRadius: 24 }, desktop && { width: 480, alignSelf: 'center', borderRadius: 20 }]}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 20, gap: 12 }}>
            <T size={18} bold>{title}</T>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Progress({ ratio, color }: { ratio: number; color?: string }) {
  const c = useTheme();
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: c.border, overflow: 'hidden' }}>
      <View style={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%`, height: 8, borderRadius: 4, backgroundColor: color ?? c.primary }} />
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return <T muted style={{ textAlign: 'center', paddingVertical: 12 }}>{text}</T>;
}
