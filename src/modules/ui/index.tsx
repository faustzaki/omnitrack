import React, { useEffect, useState } from 'react';
import { FlatList, type FlatListProps, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, TextInputProps, View, ViewStyle, StyleProp } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { ChevronLeft, Inbox, TradeDown, TradeUp } from './icons';
import { useTheme } from '../../constants/theme';
import { groupDigits, localDate, parseDate, rupiah, toNumber } from '../../lib/format';
import { useCompact, useLayout } from '../../lib/layout';
import { Backdrop, Grain, Halftone } from './Backdrop';
import { Grow, Press, Reveal } from './motion';
import { ToastHost } from './ToastHost';
import { ConfirmHost } from './ConfirmHost';
import { Logo } from './Logo';
import { useToast } from '../../lib/toast';
import { tr, trName } from '../../lib/i18n';

export { Grow, Loop, Press, Reveal } from './motion';

export const NAV_SPACE = 110;


/** Anak-anak langsung dimunculkan berurutan. Isi fragment dianggap anak langsung. */
function stagger(node: React.ReactNode, offset = 0) {
  const inner = React.isValidElement<{ children?: React.ReactNode }>(node) && node.type === React.Fragment ? node.props.children : node;
  return React.Children.toArray(inner).map((child, i) => {
    // Sheet tidak punya tempat di layar; Columns dan Grid mengatur jedanya sendiri.
    if (React.isValidElement(child) && (child.type === Sheet || child.type === Columns || child.type === Grid)) return child;
    return <Reveal key={React.isValidElement(child) ? child.key : i} index={i + offset}>{child}</Reveal>;
  });
}

/** `wide`: layar memakai dua kolom, jadi boleh melebar kalau ruangnya cukup. */
type ListProps = Pick<FlatListProps<any>, 'data' | 'renderItem' | 'keyExtractor' | 'ListEmptyComponent'>;

/** `list`: baris panjang di bawah isi layar; hanya baris yang terlihat yang dibuat. */
export function Screen({ title, back, right, logo, wide, maxWidth = 640, list, children }: { title: string; back?: boolean; right?: React.ReactNode; logo?: boolean; wide?: boolean; maxWidth?: number; list?: ListProps; children: React.ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { desktop, columns } = useLayout();
  const compact = useCompact();
  const sidebar = desktop && !compact;
  const content: ViewStyle = { padding: desktop ? 32 : 16, paddingTop: insets.top + (desktop ? 24 : 12), paddingBottom: (sidebar ? 32 : NAV_SPACE) + insets.bottom, width: '100%', maxWidth: wide && columns ? 1100 : maxWidth, alignSelf: 'center' };
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
        {back && !sidebar && (
          <Press accessibilityLabel={tr('Kembali')} hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
            <ChevronLeft color={c.text} size={26} />
          </Press>
        )}
        {logo && <Logo size={30} />}
        {logo && title === 'OmniTrack' ? (
          <View style={{ flex: 1 }} />
        ) : (
          <Title>{title}</Title>
        )}
        {right}
      </View>
      {stagger(children)}
    </>
  );
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <Backdrop theme={c} />
      {list ? (
        <FlatList {...list} keyboardShouldPersistTaps="handled" initialNumToRender={12} windowSize={7} ListHeaderComponent={<View style={{ gap: 12, paddingBottom: 12 }}>{body}</View>} contentContainerStyle={content} />
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...content, gap: 12 }}>{body}</ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

/** Dua kolom di layar lebar; di HP ditumpuk dengan urutan kiri lalu kanan. */
export function Columns({ left, right }: { left: React.ReactNode; right: React.ReactNode }) {
  const { columns } = useLayout();
  const column = columns ? { flex: 1, minWidth: 0, gap: 12 } : { gap: 12 };
  return (
    <View style={{ flexDirection: columns ? 'row' : 'column', alignItems: columns ? 'flex-start' : 'stretch', gap: 12 }}>
      <View style={column}>{stagger(left)}</View>
      <View style={column}>{stagger(right, 2)}</View>
    </View>
  );
}

/** Daftar kartu: dua per baris di layar lebar. */
export function Grid({ children }: { children: React.ReactNode }) {
  const { columns } = useLayout();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 }}>
      {React.Children.map(children, (child, i) => child && <Reveal index={i} style={{ width: columns ? '48.5%' : '100%' }}>{child}</Reveal>)}
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return <View style={[{ backgroundColor: c.card, borderColor: c.border, borderWidth: c.borderWidth, borderRadius: c.radius, boxShadow: c.shadow, padding: 16, gap: 10 }, style]}>{children}</View>;
}

/** Kartu utama bergradien. Warna teks di dalamnya: `onHero`. */
export function Hero({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  const ledger = c.backdrop === 'ruled';
  return (
    <View style={{ borderColor: c.border, borderWidth: c.backdrop === 'aura' ? 0 : c.borderWidth, borderRadius: c.radius, boxShadow: c.shadow }}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: c.radius - c.borderWidth, overflow: 'hidden' }]}>
        <LinearGradient colors={c.hero} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0.1 }} style={StyleSheet.absoluteFill} />
        {c.backdrop === 'aura' && (
          <>
            <Halftone color={c.onHero} opacity={0.2} size={170} />
            <Grain opacity={0.45} />
          </>
        )}
        {ledger && <View style={{ position: 'absolute', top: 0, bottom: 0, left: 16, width: 1, backgroundColor: c.accent }} />}
      </View>
      <View style={{ padding: 20, paddingLeft: ledger ? 32 : 20, gap: 12 }}>{children}</View>
    </View>
  );
}

type TProps = { children: React.ReactNode; size?: number; muted?: boolean; bold?: boolean; display?: boolean; title?: boolean; color?: string; style?: object; numberOfLines?: number };
export function T({ children, size = 14, muted, bold, display, title, color, style, numberOfLines }: TProps) {
  const c = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ color: color ?? (muted ? c.muted : c.text), fontSize: size, fontFamily: title ? c.font.title : display ? c.font.display : bold ? c.font.semibold : c.font.body, ...(display && { letterSpacing: size * -0.02 }) }, style]}>
      {children}
    </Text>
  );
}

const INK_FROM = [242, 236, 138];
const INK_TO = [245, 239, 220];

/** Judul halaman: kuning pucat yang memudar ke krem, sama dengan tulisan logo. */
export function Title({ children }: { children: string }) {
  const c = useTheme();
  const ink = c.dark && !c.flat;
  const web = ink && Platform.OS === 'web';
  const style = { flexShrink: 1, color: c.text, fontSize: 30, letterSpacing: -0.5, fontFamily: c.font.title };
  const clip = { color: 'transparent', backgroundImage: `linear-gradient(20deg, rgb(${INK_FROM}) 12%, rgb(${INK_TO}) 58%)`, backgroundClip: 'text', WebkitBackgroundClip: 'text' } as object;
  // Di HP teks tidak bisa diisi gradien, jadi warnanya bergeser per huruf.
  const shade = (i: number) => {
    const k = Math.min(1, i / Math.max(1, children.length * 0.6));
    return `rgb(${INK_FROM.map((v, n) => Math.round(v + (INK_TO[n]! - v) * k)).join(',')})`;
  };
  return (
    <View style={{ flex: 1, minWidth: 0, flexDirection: 'row' }}>
      <Text accessibilityRole="header" accessibilityLabel={children} style={[style, web && clip]}>
        {ink && !web ? [...children].map((ch, i) => <Text key={i} style={{ color: shade(i) }}>{ch}</Text>) : children}
      </Text>
    </View>
  );
}

/** Nominal berwarna: hijau dengan grafik naik, merah dengan grafik turun. */
export function Amount({ value, up, sign, size = 14 }: { value: number; up: boolean; sign?: boolean; size?: number }) {
  const c = useTheme();
  const color = up ? c.green : c.red;
  const Icon = up ? TradeUp : TradeDown;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Icon size={size + 3} color={color} strokeWidth={2} />
      <T bold size={size} color={color} numberOfLines={1}>{sign ? (up ? '+' : '-') : ''}{rupiah(value)}</T>
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
}

export function Button({ label, onPress, variant = 'primary', icon, disabled, style }: { label: string; onPress: () => void; variant?: 'primary' | 'outline' | 'danger'; icon?: React.ReactNode; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const bg = variant === 'primary' ? c.primary : c.card;
  const fg = variant === 'primary' ? c.onPrimary : variant === 'danger' ? c.red : c.text;
  return (
    <Press
      disabled={disabled}
      onPress={onPress}
      style={[{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 46, paddingHorizontal: 14, borderRadius: c.control, backgroundColor: bg, boxShadow: c.shadow, borderWidth: variant === 'primary' && !c.shadow ? 0 : c.borderWidth, borderColor: variant === 'danger' ? c.red : c.border, opacity: disabled ? 0.5 : 1 }, style]}
    >
      {icon}
      <Text style={{ color: fg, fontFamily: c.font.semibold, fontSize: 14 }}>{label}</Text>
    </Press>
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
        style={[{ minHeight: 46, borderWidth: c.borderWidth, borderColor: c.border, borderRadius: c.control, paddingHorizontal: 14, color: c.text, fontFamily: c.font.body, fontSize: 15, backgroundColor: c.field, outlineColor: c.primary }, props.style]}
      />
    </View>
  );
}

export function MoneyInput({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return <Input label={label} keyboardType="numeric" placeholder="0" value={groupDigits(value)} onChangeText={(s) => onChange(toNumber(s))} />;
}

export function Chips<V extends string>({ options, value, onChange }: { options: { value: V; label: string; icon?: React.ReactNode }[]; value: V; onChange: (v: V) => void }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Press key={o.value} accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: o.icon ? 8 : 14, paddingRight: 14, paddingVertical: o.icon ? 6 : 8, borderRadius: c.control, borderWidth: c.borderWidth, borderColor: on && !c.shadow ? c.primary : c.border, backgroundColor: on ? c.primary : c.card }}>
            {o.icon}
            <Text style={{ color: on ? c.onPrimary : c.muted, fontFamily: c.font.medium, fontSize: 13 }}>{o.label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

export const toOptions = (list: readonly string[]) => list.map((v) => ({ value: v, label: trName(v) }));

export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  if (Platform.OS === 'web') return <Input label={label} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" />;
  return (
    <View style={{ gap: 6 }}>
      <T size={12} muted>{label}</T>
      <Pressable onPress={() => setOpen(true)} style={{ minHeight: 46, justifyContent: 'center', borderWidth: c.borderWidth, borderColor: c.border, borderRadius: c.control, backgroundColor: c.field, paddingHorizontal: 14 }}>
        <T size={15} muted={!value}>{value || tr('Pilih tanggal')}</T>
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
  useEffect(() => {
    if (!visible) return;
    useToast.setState((s) => ({ sheets: s.sheets + 1 }));
    return () => useToast.setState((s) => ({ sheets: s.sheets - 1 }));
  }, [visible]);
  // HP: lembar dari bawah. Desktop: dialog di tengah.
  return (
    <Modal visible={visible} transparent animationType={desktop ? 'fade' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: desktop ? 'center' : 'flex-end' }}>
        <Pressable accessibilityLabel={tr('Tutup')} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]} />
        <View style={[{ maxHeight: '85%', backgroundColor: c.card, borderColor: c.border, borderWidth: c.borderWidth, borderTopLeftRadius: c.radius, borderTopRightRadius: c.radius }, desktop && { width: 480, alignSelf: 'center', borderRadius: c.radius }]}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 20, gap: 12 }}>
            <T size={24} title>{title}</T>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
      <ConfirmHost inSheet />
      <ToastHost inSheet />
    </Modal>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const c = useTheme();
  // Prop khusus web supaya warna tombolnya ikut tema.
  const web = Platform.OS === 'web' ? { activeThumbColor: c.id === 'bifrost' || c.id === 'polos' ? '#FFFFFF' : c.onPrimary } : {};
  // Tema lime (Bifrost, Polos) menyala lavender; tema lain memakai warna utamanya.
  const lime = c.id === 'bifrost' || c.id === 'polos';
  const on = lime ? '#A594E6' : c.primary;
  const thumb = lime ? '#FFFFFF' : c.onPrimary;
  return <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: on, false: c.border }} thumbColor={value ? thumb : c.muted} {...web} />;
}

export function Progress({ ratio, color, track }: { ratio: number; color?: string; track?: string }) {
  const c = useTheme();
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: track ?? (c.shadow ? '#E9DDB4' : c.border), overflow: 'hidden' }}>
      <Grow axis="x" style={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%`, height: 8, borderRadius: 4, backgroundColor: color ?? c.primary }} />
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingVertical: 12 }}>
      <Inbox size={28} color={c.muted} />
      <T muted style={{ textAlign: 'center' }}>{text}</T>
    </View>
  );
}
