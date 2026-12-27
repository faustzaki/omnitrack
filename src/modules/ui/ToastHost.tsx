import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, CircleAlert, Info, Trash2 } from './icons';
import { round, useTheme } from '../../constants/theme';
import { closeToast, dataChanged, toast, useToast, type ToastData } from '../../lib/toast';
import { flushToSupabase } from '../../services/syncQueue';
import { Press, useMotion } from './motion';
import { tr } from '../../lib/i18n';
import { AiAssemble } from './Logo';

const DROP = { from: { opacity: 0, transform: [{ translateY: -24 }, { scale: 0.95 }] }, to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } };
const POP = { '0%': { transform: [{ scale: 0 }] }, '70%': { transform: [{ scale: 1.25 }] }, '100%': { transform: [{ scale: 1 }] } };
const DRAIN = { from: { transform: [{ scaleX: 1 }] }, to: { transform: [{ scaleX: 0 }] } };

function ToastCard({ data }: { data: ToastData }) {
  const c = useTheme();
  const motion = useMotion();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const life = data.undo ? 7000 : 3500;
  const [left] = useState(() => Math.max(300, life - (Date.now() - data.at)));
  const color = data.kind === 'error' ? c.red : data.kind === 'info' ? c.primary : c.green;
  const deleted = data.flash === 'deleted';
  const Icon = data.kind === 'error' ? CircleAlert : data.kind === 'info' ? Info : Check;

  // Selagi ditanya "yakin?", toast tidak boleh hilang sendiri.
  useEffect(() => {
    if (asking) return;
    const timer = setTimeout(closeToast, left);
    return () => clearTimeout(timer);
  }, [asking, left]);

  const undo = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await data.undo?.();
      dataChanged();
      flushToSupabase();
      toast.info(deleted ? tr('Data dikembalikan.') : tr('Dibatalkan.'));
    } catch (error) {
      console.error(error);
      toast.error(tr('Gagal mengurungkan.'));
    }
  };

  const action = (label: string, onPress: () => void, filled?: boolean) => (
    <Press onPress={onPress} disabled={busy} style={{ paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', borderRadius: c.control, backgroundColor: filled ? c.primary : 'transparent', borderWidth: c.borderWidth, borderColor: filled ? c.primary : c.border }}>
      <Text style={{ fontSize: 13, fontFamily: c.font.semibold, color: filled ? c.onPrimary : c.text }}>{label}</Text>
    </Press>
  );

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        { width: '100%', maxWidth: 420, overflow: 'hidden', backgroundColor: c.card, borderWidth: c.borderWidth, borderColor: c.border, borderRadius: Math.min(c.radius, 20), boxShadow: c.print ? undefined : c.shadow ?? '0px 10px 30px rgba(0,0,0,0.28)' },
        motion && { animationName: DROP, animationDuration: 320, animationTimingFunction: 'ease-out' },
      ]}
    >
      <View style={{ padding: 12, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Animated.View style={[{ width: 28, height: 28, borderRadius: round(c, 14), alignItems: 'center', justifyContent: 'center', backgroundColor: color }, motion && { animationName: POP, animationDuration: 420, animationDelay: 120, animationFillMode: 'both' }]}>
            <Icon size={16} color={c.card} strokeWidth={2.4} />
          </Animated.View>
          <Text style={{ flex: 1, color: c.text, fontFamily: c.font.medium, fontSize: 13 }}>{asking ? tr('Yakin urungkan simpanan ini?') : data.message}</Text>
        </View>
        {data.undo && (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            {asking ? (
              <>
                {action(tr('Tidak'), () => setAsking(false))}
                {action(tr('Ya, urungkan'), undo, true)}
              </>
            ) : (
              <>
                {/* Mengembalikan data yang terhapus tidak berisiko, jadi tidak perlu ditanya lagi. */}
                {action(tr('Urungkan'), deleted ? undo : () => setAsking(true))}
                {action(deleted ? tr('Oke') : tr('Konfirmasi'), closeToast, true)}
              </>
            )}
          </View>
        )}
      </View>
      {motion && !asking && <Animated.View style={{ height: 3, backgroundColor: color, transformOrigin: 'left', animationName: DRAIN, animationDuration: life, animationDelay: left - life, animationTimingFunction: 'linear', animationFillMode: 'both' }} />}
    </Animated.View>
  );
}

const FLASH_MS = 1500;
const FLASH = { '0%': { opacity: 0 }, '12%': { opacity: 1 }, '80%': { opacity: 1 }, '100%': { opacity: 0 } };

/** Tampilan "Tersimpan" atau "Terhapus" di tengah layar; tidak menghalangi sentuhan. */
function ResultFlash({ kind, at }: { kind: NonNullable<ToastData['flash']>; at: number }) {
  const c = useTheme();
  const motion = useMotion();
  const [visible, setVisible] = useState(() => Date.now() - at < FLASH_MS / 2);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), FLASH_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!motion || !visible) return null;
  return (
    <Animated.View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', zIndex: 99, animationName: FLASH, animationDuration: FLASH_MS, animationFillMode: 'both' }}>
      <View style={{ alignItems: 'center', gap: 12, paddingVertical: 24, paddingHorizontal: 36, borderRadius: c.radius, backgroundColor: c.card, borderWidth: c.borderWidth, borderColor: c.border }}>
        {kind === 'saved' ? <AiAssemble /> : (
          <Animated.View style={{ width: 72, height: 72, borderRadius: round(c, 36), alignItems: 'center', justifyContent: 'center', backgroundColor: `${c.red}22`, animationName: POP, animationDuration: 420, animationFillMode: 'both' }}>
            <Trash2 size={34} color={c.red} />
          </Animated.View>
        )}
        <Text style={{ color: c.text, fontSize: 18, fontFamily: c.font.semibold }}>{kind === 'saved' ? tr('Tersimpan') : tr('Terhapus')}</Text>
      </View>
    </Animated.View>
  );
}

/** Dipasang di akar dan di dalam pop up, karena pop up menutupi akar. */
export function ToastHost({ inSheet }: { inSheet?: boolean }) {
  const insets = useSafeAreaInsets();
  const current = useToast((s) => s.current);
  const sheets = useToast((s) => s.sheets);
  if (!current || (!inSheet && sheets > 0)) return null;
  return (
    <>
    {current.flash && <ResultFlash key={`flash-${current.id}`} kind={current.flash} at={current.at} />}
    <View style={{ position: 'absolute', top: insets.top + 12, left: 12, right: 12, alignItems: 'center', pointerEvents: 'box-none', zIndex: 100 }}>
      <ToastCard key={current.id} data={current} />
    </View>
    </>
  );
}
