import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { TriangleAlert } from './icons';
import { useTheme } from '../../constants/theme';
import { useConfirm } from '../../lib/confirm';
import { useToast } from '../../lib/toast';
import { Loop, Press, useMotion } from './motion';

const POP = { from: { opacity: 0, transform: [{ scale: 0.9 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };

/** Seperti ToastHost: dipasang di akar dan di dalam pop up lain. */
export function ConfirmHost({ inSheet }: { inSheet?: boolean }) {
  const c = useTheme();
  const motion = useMotion();
  const ask = useConfirm((s) => s.current);
  const sheets = useToast((s) => s.sheets);
  if (!ask || (!inSheet && sheets > 0)) return null;
  const close = () => useConfirm.setState({ current: null });

  const button = (label: string, onPress: () => void, danger?: boolean) => (
    <Press onPress={onPress} style={{ flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: c.control, backgroundColor: danger ? c.red : c.card, borderWidth: c.borderWidth, borderColor: danger ? c.red : c.border }}>
      <Text style={{ fontFamily: c.font.semibold, fontSize: 14, color: danger ? c.card : c.text }}>{label}</Text>
    </Press>
  );

  const body = (
    <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 90 }]}>
      <Pressable accessibilityLabel="Batal" onPress={close} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
      <Animated.View accessibilityViewIsModal style={[{ width: '100%', maxWidth: 340, padding: 20, gap: 12, alignItems: 'center', backgroundColor: c.card, borderWidth: c.borderWidth, borderColor: c.border, borderRadius: c.radius, boxShadow: c.shadow }, motion && { animationName: POP, animationDuration: 220, animationTimingFunction: 'ease-out' }]}>
        <Loop kind="breathe" duration={800}>
          <TriangleAlert size={34} color={c.red} />
        </Loop>
        <Text style={{ fontFamily: c.font.display, fontSize: 20, color: c.text, textAlign: 'center' }}>{ask.title}</Text>
        <Text style={{ fontFamily: c.font.body, fontSize: 13, lineHeight: 19, color: c.muted, textAlign: 'center' }}>{ask.message}</Text>
        <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
          {button('Batal', close)}
          {button(ask.yes, () => { close(); ask.onYes(); }, true)}
        </View>
      </Animated.View>
    </View>
  );

  if (inSheet) return body;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      {body}
    </Modal>
  );
}
