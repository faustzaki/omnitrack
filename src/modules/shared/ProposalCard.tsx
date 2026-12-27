import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../constants/theme';
import { tr, trName } from '../../lib/i18n';
import { actionPage, type AiAction, type Step } from '../../services/aiActions';
import { Button, Press, Row, T } from '../ui';
import { Check, ChevronRight } from '../ui/icons';
import { WRAP } from './Reply';

/** Usulan perubahan dari OmniAI: pilih yang mau disimpan, ketuk untuk melihat detail dan halaman tujuannya. */
export function ProposalCard({ actions, steps, onSave, onCancel }: { actions: AiAction[]; steps: Step[]; onSave: (chosen: AiAction[]) => void; onCancel: () => void }) {
  const c = useTheme();
  const router = useRouter();
  const [skipped, setSkipped] = useState<number[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const many = steps.length > 1;
  const chosen = actions.filter((_, i) => !skipped.includes(i));
  const flip = (i: number) => setSkipped((list) => (list.includes(i) ? list.filter((n) => n !== i) : [...list, i]));

  return (
    <>
      {steps.map((s, i) => {
        const on = !skipped.includes(i);
        const page = actionPage(actions[i]?.aksi ?? '');
        return (
          <View key={i} style={{ paddingTop: 8, borderTopWidth: 1, borderColor: c.border, gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {many && (
                <Press accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={s.title} hitSlop={10} onPress={() => flip(i)} style={{ width: 22, height: 22, marginTop: 1, borderRadius: Math.min(c.radius, 7), borderWidth: 1.5, borderColor: on ? c.primary : c.muted, backgroundColor: on ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {on && <Check size={14} color={c.onPrimary} />}
                </Press>
              )}
              <Press accessibilityLabel={tr('Lihat detail {0}', s.title)} accessibilityState={{ expanded: open === i }} onPress={() => setOpen(open === i ? null : i)} style={{ flexDirection: 'row', flexShrink: 1, gap: 8, opacity: on ? 1 : 0.5 }}>
                <View style={{ flexShrink: 1, gap: 2 }}>
                  <T bold color={s.danger ? c.red : c.text} style={WRAP}>{s.title}</T>
                  <T muted size={12}>{tr('Ke halaman {0}', tr(page.name))}</T>
                </View>
                <View style={{ transform: [{ rotate: open === i ? '90deg' : '0deg' }] }}>
                  <ChevronRight size={16} color={c.muted} />
                </View>
              </Press>
            </View>
            {open === i && (
              <View style={{ gap: 4, padding: 10, borderRadius: Math.min(c.radius, 12), backgroundColor: c.field }}>
                {s.detail.split(' · ').map((line, n) => (
                  <T key={n} size={13} style={WRAP}>{trName(line)}</T>
                ))}
                <Press hitSlop={8} onPress={() => router.navigate(page.path as never)} style={{ paddingTop: 4 }}>
                  <T size={13} bold color={c.primary}>{tr('Buka halaman {0}', tr(page.name))}</T>
                </Press>
              </View>
            )}
          </View>
        );
      })}
      <Row style={{ flexWrap: 'wrap', marginTop: 2 }}>
        <Button label={tr('Batal')} variant="outline" onPress={onCancel} />
        <Button
          label={steps.some((s, i) => s.danger && !skipped.includes(i)) ? tr('Ya, jalankan') : many ? tr('Simpan {0}', chosen.length) : tr('Simpan')}
          disabled={chosen.length === 0}
          onPress={() => onSave(chosen)}
        />
      </Row>
    </>
  );
}
