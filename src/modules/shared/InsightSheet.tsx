import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../constants/theme';
import type { Insight } from '../../lib/finance';
import { tr } from '../../lib/i18n';
import { Button, Press, Row, Sheet, T } from '../ui';
import { ChevronRight, Idea } from '../ui/icons';
import { AiMark } from '../ui/Logo';

type Group = { title: string; list: Insight[]; ai?: boolean };

/** Semua insight dalam satu pop up; ketuk salah satu untuk melihat rinciannya. `focus`: yang langsung terbuka. */
export function InsightSheet({ focus, groups, mask, onClose }: { focus: string | null; groups: Group[]; mask: (text: string) => string; onClose: () => void }) {
  const c = useTheme();
  const router = useRouter();
  const [opened, setOpened] = useState<string | null>(null);
  const current = opened ?? focus;

  const close = () => {
    setOpened(null);
    onClose();
  };
  const ask = (i: Insight) => {
    close();
    router.navigate({ pathname: '/ai', params: { ask: tr('Jelaskan lebih lanjut: {0}', mask(i.title)) } });
  };

  return (
    <Sheet visible={focus !== null} title={tr('Insight')} onClose={close}>
      {groups.filter((g) => g.list.length).map((g) => (
        <View key={g.title} style={{ gap: 8 }}>
          <Row style={{ gap: 8 }}>
            {g.ai ? <AiMark /> : <Idea size={18} color={c.amber} />}
            <T bold>{g.title}</T>
          </Row>
          {g.list.map((i) => {
            const open = current === i.id;
            return (
              <View key={i.id} style={{ padding: 12, gap: 8, borderRadius: Math.min(c.radius, 16), borderWidth: 1, borderColor: open ? c.primary : c.border, backgroundColor: c.field }}>
                <Press accessibilityLabel={mask(i.title)} accessibilityState={{ expanded: open }} onPress={() => setOpened(open ? '' : i.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T bold size={13}>{mask(i.title)}</T>
                    <T muted size={13}>{mask(i.body)}</T>
                  </View>
                  <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
                    <ChevronRight size={16} color={c.muted} />
                  </View>
                </Press>
                {open && (
                  <>
                    {!!i.detail && <T size={13}>{mask(i.detail)}</T>}
                    <Button label={tr('Tanya OmniAI')} variant="outline" onPress={() => ask(i)} />
                  </>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </Sheet>
  );
}
// Screen tidak membungkus lapisan melayang dengan animasi masuk.
InsightSheet.overlay = true;
