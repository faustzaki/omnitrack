// src/modules/finance/BudgetAlert.tsx
// Daily budget status card. Flat surface (no blur), accent carries the state, and a
// visible track means 0% still reads as "nothing spent yet" instead of an empty box.
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { CheckCircle2, AlertTriangle, Siren } from 'lucide-react-native';
import { COLORS, FONTS, FONT_SIZE, RADIUS, SPACING, SHADOWS } from '../../constants/theme';

interface BudgetAlertProps {
  dailyTarget: number;
  dailyExpense: number;
  onPress?: () => void;
}

export const BudgetAlert = ({ dailyTarget, dailyExpense, onPress }: BudgetAlertProps) => {
  const rawPct = dailyTarget > 0 ? (dailyExpense / dailyTarget) * 100 : 0;
  const pct = Math.max(0, Math.round(rawPct));
  const fill = Math.min(rawPct, 100) / 100;

  let statusText = 'AMAN';
  let accent: string = COLORS.GREEN;
  let wash: string = COLORS.LIME_WASH;
  let Icon = CheckCircle2;
  const isExceeded = rawPct > 100;

  if (isExceeded) {
    statusText = 'Melewati budget';
    accent = COLORS.RED;
    wash = COLORS.RED_WASH;
    Icon = Siren;
  } else if (rawPct >= 80) {
    statusText = 'Mendekati limit';
    accent = COLORS.AMBER;
    wash = COLORS.AMBER_WASH;
    Icon = AlertTriangle;
  }

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} disabled={!onPress}>
      <View style={[styles.card, { borderColor: `${accent}55` }]}>
        <View style={[styles.headerRow, { backgroundColor: wash, borderRadius: RADIUS.md }]}>
          <View style={styles.statusGroup}>
            <Icon color={accent} size={18} />
            <Text style={[styles.statusText, { color: accent }]}>{statusText}</Text>
          </View>
          <Text style={styles.pct}>{pct}%</Text>
        </View>

        <View style={styles.track}>
          <View style={[styles.trackFill, { width: `${fill * 100}%`, backgroundColor: accent }]} />
        </View>

        <View style={styles.figuresRow}>
          <View>
            <Text style={styles.label}>Pengeluaran</Text>
            <Text style={styles.value}>Rp {dailyExpense.toLocaleString('id-ID')}</Text>
          </View>
          <View style={styles.alignEnd}>
            <Text style={styles.label}>Target harian</Text>
            <Text style={styles.value}>Rp {dailyTarget.toLocaleString('id-ID')}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.CARD,
    borderWidth: 1,
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    ...SHADOWS.card,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
  },
  statusGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  statusText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: FONT_SIZE.sm,
    letterSpacing: 0.6,
  },
  pct: {
    fontFamily: FONTS.displaySemiBold,
    fontSize: FONT_SIZE.lg,
    color: COLORS.TEXT_PRIMARY,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(245, 240, 220, 0.10)',
    marginTop: SPACING.md,
    overflow: 'hidden',
  },
  trackFill: {
    height: 4,
    borderRadius: 2,
  },
  figuresRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.BORDER,
  },
  alignEnd: { alignItems: 'flex-end' },
  label: {
    fontFamily: FONTS.body,
    fontSize: FONT_SIZE.xs,
    color: COLORS.TEXT_TERTIARY,
    marginBottom: 2,
  },
  value: {
    fontFamily: FONTS.displayMedium,
    fontSize: FONT_SIZE.md,
    color: COLORS.TEXT_PRIMARY,
    fontVariant: ['tabular-nums'],
  },
});
