import React from 'react';
import { View } from 'react-native';
import type { Insight } from '../../lib/finance';
import { tr } from '../../lib/i18n';
import { Row, T } from '../ui';
import { AiMark } from '../ui/Logo';

/** Insight buatan AI, ditandai ikon supaya beda dari pengamatan yang dihitung aplikasi. */
export function AiAdvice({ list, mask }: { list: Insight[]; mask: (text: string) => string }) {
  if (list.length === 0) return null;
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ gap: 8 }}>
        <AiMark />
        <T bold>{tr('Insight OmniAI')}</T>
      </Row>
      {list.map((i) => (
        <View key={i.id} style={{ gap: 2, paddingLeft: 28 }}>
          <T bold size={13}>{mask(i.title)}</T>
          <T muted size={13}>{mask(i.body)}</T>
        </View>
      ))}
    </View>
  );
}
