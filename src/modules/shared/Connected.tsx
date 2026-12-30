import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../../constants/theme';
import { tr } from '../../lib/i18n';
import { Row, T } from '../ui';
import { Check } from '../ui/icons';

/** Label untuk sambungan yang sudah diisi, supaya tidak terlihat seperti minta diisi lagi. */
export function Connected({ title, detail }: { title: string; detail: string }) {
  const c = useTheme();
  return (
    <Row style={{ gap: 10, padding: 12, borderRadius: Math.min(c.radius, 16), borderWidth: 1, borderColor: c.green }}>
      <Check size={20} color={c.green} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Row style={{ gap: 8, justifyContent: 'space-between' }}>
          <T bold style={{ flex: 1 }}>{title}</T>
          <T bold size={12} color={c.green}>{tr('Terhubung')}</T>
        </Row>
        <T muted size={12}>{detail}</T>
      </View>
    </Row>
  );
}
