import React, { useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, type FlatListProps, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, TextInputProps, useWindowDimensions, View, ViewStyle, StyleProp } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { NavigationContext } from '@react-navigation/native';
import { ChevronLeft, Inbox, TradeDown, TradeUp } from './icons';
import { useTheme } from '../../constants/theme';
import { groupDigits, localDate, parseDate, rupiah, toNumber } from '../../lib/format';
import { useCompact, useLayout } from '../../lib/layout';
import { Backdrop, Crawl, Grain, Halftone, Scrim } from './Backdrop';
import { Fill, GLIDE, Grow, Press, Reveal, useGlide, useMotion, useNativeDriver } from './motion';
import { Lettering } from './Lettering';
import { ToastHost } from './ToastHost';
import { ConfirmHost } from './ConfirmHost';
import { Logo } from './Logo';
import { useToast } from '../../lib/toast';
import { tr, trName } from '../../lib/i18n';

export { Dither } from './Backdrop';
export { Grow, Press, Reveal } from './motion';

export const NAV_SPACE = 110;


/** Anak-anak langsung dimunculkan berurutan. Isi fragment dianggap anak langsung. */
function stagger(node: React.ReactNode, offset = 0) {
  const inner = React.isValidElement<{ children?: React.ReactNode }>(node) && node.type === React.Fragment ? node.props.children : node;
  return React.Children.toArray(inner).map((child, i) => {
    // Sheet tidak punya tempat di layar; Columns dan Grid mengatur jedanya sendiri.
    if (React.isValidElement(child) && (child.type === Sheet || child.type === Columns || child.type === Grid || (child.type as { overlay?: boolean }).overlay)) return child;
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
  // Posisi gulir hanya dibaca oleh latar tema Tinta.
  const scroll = useRef(new Animated.Value(0)).current;
  const track = c.backdrop === 'serpent' ? { scrollEventThrottle: 16, onScroll: Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], { useNativeDriver }) } : {};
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
        {c.print && right ? <View style={{ backgroundColor: c.bg, padding: 6, marginRight: -6 }}>{right}</View> : right}
      </View>
      {stagger(children)}
    </>
  );
  return (
    // Android edge-to-edge tidak mengecilkan jendela saat keyboard muncul, jadi ruangnya dibuat sendiri.
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg }}>
      <Backdrop theme={c} scroll={scroll} />
      {list ? (
        <Animated.FlatList {...list} {...track} keyboardShouldPersistTaps="handled" initialNumToRender={12} windowSize={7} ListHeaderComponent={<View style={{ gap: 12, paddingBottom: 12 }}>{body}</View>} contentContainerStyle={content} />
      ) : (
        <Animated.ScrollView {...track} keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...content, gap: 12 }}>{body}</Animated.ScrollView>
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
      {c.print && <Crawl />}
      <View style={{ padding: 20, paddingTop: c.print ? 4 : 20, paddingLeft: ledger ? 32 : 20, gap: 12 }}>{children}</View>
    </View>
  );
}

type TProps = { children: React.ReactNode; size?: number; muted?: boolean; bold?: boolean; display?: boolean; title?: boolean; color?: string; style?: object; numberOfLines?: number; selectable?: boolean };
export function T({ children, size = 14, muted, bold, display, title, color, style, numberOfLines, selectable }: TProps) {
  const c = useTheme();
  return (
    <Text numberOfLines={numberOfLines} selectable={selectable} style={[{ color: color ?? (muted ? c.muted : c.text), fontSize: size, fontFamily: title ? c.font.title : display ? c.font.display : bold ? c.font.semibold : c.font.body, ...(display && { letterSpacing: size * -0.02 }) }, style]}>
      {children}
    </Text>
  );
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Judul halaman, sewarna dengan logo: kuning pucat ke krem di Bifrost, warna utama ke warna teks di tema lain. */
export function Title({ children }: { children: string }) {
  const c = useTheme();
  const [from, to] = c.id === 'bifrost' ? [[242, 236, 138], [245, 239, 220]] : [rgb(c.primary), rgb(c.text)];
  const ink = !c.flat;
  if (c.print) return <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-start' }}><View style={{ backgroundColor: c.bg, paddingRight: 8 }}><Lettering size={38} header>{children}</Lettering></View></View>;
  const web = ink && Platform.OS === 'web';
  const style = { flexShrink: 1, color: c.text, fontSize: 30, letterSpacing: -0.5, fontFamily: c.font.title };
  const clip = { color: 'transparent', backgroundImage: `linear-gradient(20deg, rgb(${from}) 12%, rgb(${to}) 58%)`, backgroundClip: 'text', WebkitBackgroundClip: 'text' } as object;
  // Di HP teks tidak bisa diisi gradien, jadi warnanya bergeser per huruf.
  const shade = (i: number) => {
    const k = Math.min(1, i / Math.max(1, children.length * 0.6));
    return `rgb(${from!.map((v, n) => Math.round(v + (to![n]! - v) * k)).join(',')})`;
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
  const color = c.print ? c.text : up ? c.green : c.red;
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
  const [held, setHeld] = useState(false);
  const bg = variant === 'primary' ? c.primary : c.card;
  const ink = variant === 'primary' ? c.onPrimary : variant === 'danger' ? c.red : c.text;
  // Gaya cetak: selama ditekan, warnanya terbalik dari bawah ke atas.
  const flipped = !!c.print && held;
  const fg = flipped ? bg : ink;
  return (
    <Press
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setHeld(true)}
      onPressOut={() => setHeld(false)}
      style={[{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 46, paddingHorizontal: 14, borderRadius: c.control, backgroundColor: bg, boxShadow: c.shadow, borderWidth: variant === 'primary' && !c.shadow && !c.print ? 0 : c.borderWidth, borderColor: variant === 'danger' ? c.red : c.border, opacity: disabled ? 0.5 : 1 }, style]}
    >
      {c.print && <Fill on={flipped} color={ink} />}
      {flipped && React.isValidElement<{ color?: string }>(icon) ? React.cloneElement(icon, { color: fg }) : icon}
      <Text style={{ color: fg, fontFamily: c.print ? c.font.medium : c.font.semibold, fontSize: 14, textTransform: c.print ? 'uppercase' : 'none' }}>{label}</Text>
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

/** Pilihan satu nilai; kalau `value` berupa daftar, beberapa pilihan bisa menyala sekaligus. */
export function Chips<V extends string>({ options, value, onChange }: { options: { value: V; label: string; icon?: React.ReactNode }[]; value: V | V[]; onChange: (v: V) => void }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = Array.isArray(value) ? value.includes(o.value) : o.value === value;
        return (
          <Press key={o.value} accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: o.icon ? 8 : 14, paddingRight: 14, paddingVertical: o.icon ? 6 : 8, borderRadius: c.control, borderWidth: c.borderWidth, borderColor: on && !c.shadow ? c.primary : c.border, backgroundColor: on && !c.print ? c.primary : c.card }}>
            {c.print && <Fill on={on} color={c.primary} />}
            {o.icon}
            <Text style={{ textTransform: c.print ? 'uppercase' : 'none', color: on ? c.onPrimary : c.print ? c.text : c.muted, fontFamily: c.font.medium, fontSize: 13 }}>{o.label}</Text>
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

const noSubscribe = () => () => {};

/** Seperti useIsFocused, tetapi juga bisa dipakai di luar navigator (Dock); di sana selalu true. */
function useScreenFocused() {
  const nav = useContext(NavigationContext);
  return useSyncExternalStore(
    nav
      ? (notify) => {
          const off = [nav.addListener('focus', notify), nav.addListener('blur', notify)];
          return () => off.forEach((stop) => stop());
        }
      : noSubscribe,
    () => nav?.isFocused() ?? true,
    () => true,
  );
}

/** HP: lembar dari bawah. Desktop: dialog di tengah. */
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const [mounted, setMounted] = useState(visible);
  const focused = useScreenFocused();
  if (visible && !mounted) setMounted(true);
  // Layar yang ditinggalkan dibekukan, jadi animasi tutupnya tidak akan pernah selesai.
  if (!visible && mounted && !focused) setMounted(false);

  useEffect(() => {
    if (!visible) return;
    useToast.setState((s) => ({ sheets: s.sheets + 1 }));
    return () => useToast.setState((s) => ({ sheets: s.sheets - 1 }));
  }, [visible]);

  if (!mounted) return null;
  return <SheetBody visible={visible} title={title} onClose={onClose} onClosed={() => setMounted(false)}>{children}</SheetBody>;
}

function SheetBody({ visible, title, onClose, onClosed, children }: { visible: boolean; title: string; onClose: () => void; onClosed: () => void; children: React.ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { desktop } = useLayout();
  const { height: screen } = useWindowDimensions();
  const motion = useMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(false);
  const [height, setHeight] = useState(0);
  const closed = useRef(onClosed);
  closed.current = onClosed;

  // Isi terakhir ditahan selama lembar menutup, karena pemanggil biasanya sudah mengosongkannya.
  const last = useRef({ title, children });
  if (visible) last.current = { title, children };

  // Layar gelap memudar di tempat dan hanya lembarnya yang meluncur. Animasi bawaan Modal
  // menggeser keduanya sekaligus, jadi gelapnya terlihat naik sebagai kotak.
  // Gerak dimulai setelah Modal tampil supaya awalnya tidak terpotong.
  useEffect(() => {
    if (visible && !shown) return;
    const run = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: !motion ? 0 : visible ? (c.print ? 500 : 340) : 220,
      easing: visible ? GLIDE : Easing.in(Easing.quad),
      useNativeDriver,
    });
    run.start(({ finished }) => finished && !visible && closed.current());
    return () => run.stop();
  }, [visible, shown, motion, progress, c.print]);

  const travel = desktop ? 28 : height || screen;
  return (
    <Modal visible transparent animationType="none" onShow={() => setShown(true)} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: desktop ? 'center' : 'flex-end', pointerEvents: visible ? 'auto' : 'none' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
          <Scrim opacity={0.45} />
          <Pressable accessibilityLabel={tr('Tutup')} onPress={onClose} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          style={[
            { maxHeight: '85%', flexShrink: 1, backgroundColor: c.card, borderColor: c.border, borderWidth: c.borderWidth, borderTopLeftRadius: c.radius, borderTopRightRadius: c.radius },
            desktop && { width: 480, alignSelf: 'center', borderRadius: c.radius },
            { opacity: desktop ? progress : 1, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [travel, 0] }) }] },
          ]}
        >
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 20, gap: 12 }}>
            {c.print ? <Lettering size={32}>{last.current.title}</Lettering> : <T size={24} title>{last.current.title}</T>}
            {c.print ? stagger(last.current.children, 1) : last.current.children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
      {visible && <ConfirmHost inSheet />}
      {visible && <ToastHost inSheet />}
    </Modal>
  );
}

function SquareToggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const c = useTheme();
  const x = useGlide(value ? 22 : 0, 260);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} aria-checked={value} hitSlop={10} onPress={() => onChange(!value)} style={{ width: 50, height: 28, padding: 4, borderWidth: 2, borderColor: c.border, backgroundColor: c.card }}>
      <Fill on={value} color={c.primary} />
      <Animated.View style={{ width: 16, height: 16, backgroundColor: value ? c.onPrimary : c.primary, transform: [{ translateX: x }] }} />
    </Pressable>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const c = useTheme();
  if (c.print) return <SquareToggle value={value} onChange={onChange} label={label} />;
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
  if (c.print) {
    const ink = color ?? c.primary;
    return (
      <View style={{ height: 12, borderWidth: 2, borderColor: ink, overflow: 'hidden' }}>
        <Grow axis="x" style={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%`, height: 8, backgroundColor: ink }} />
      </View>
    );
  }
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
