import React from 'react';
import { View } from 'react-native';
import { tr } from '../../lib/i18n';
import { Row, T } from '../ui';
import { AiMark } from '../ui/Logo';

/** Saran buatan AI, ditandai ikon supaya beda dari insight yang dihitung aplikasi. */
export function AiAdvice({ list }: { list: string[] }) {
  if (list.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <Row style={{ gap: 8 }}>
        <AiMark />
        <T bold size={13}>{tr('Saran OmniAI')}</T>
      </Row>
      {list.map((text, i) => (
        <T key={i} size={13} style={{ paddingLeft: 28 }}>{text}</T>
      ))}
    </View>
  );
}
