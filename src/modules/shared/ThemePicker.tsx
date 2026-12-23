import React from 'react';
import { StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Check } from '../ui/icons';
import { getTheme, THEME_IDS, useTheme, usePrefersDark, type Theme } from '../../constants/theme';
import { useSettingsStore } from '../../stores/settingsStore';
import { Press, Row, T } from '../ui';
import { tr } from '../../lib/i18n';

/** Contoh kecil layar dengan warna, huruf, dan bentuk milik temanya. */
function Preview({ t }: { t: Theme }) {
  const radius = Math.round(t.radius / 2);
  return (
    <View style={{ height: 92, padding: 10, gap: 8, backgroundColor: t.bg }}>
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 10, borderRadius: radius, overflow: 'hidden', borderWidth: t.backdrop === 'aura' ? 0 : t.borderWidth, borderColor: t.border }}>
        <LinearGradient colors={t.hero} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0.1 }} style={StyleSheet.absoluteFill} />
        <T display size={17} color={t.onHero} style={{ fontFamily: t.font.display }}>Rp 25.000</T>
      </View>
      <Row style={{ gap: 6 }}>
        <View style={{ flex: 1, height: 16, borderRadius: Math.min(8, t.control), backgroundColor: t.primary }} />
        <View style={{ flex: 1, height: 16, borderRadius: Math.min(8, t.control), backgroundColor: t.card, borderWidth: 1, borderColor: t.border }} />
      </Row>
    </View>
  );
}

export function ThemePicker() {
  const c = useTheme();
  const dark = usePrefersDark();
  const { themeId, setThemeId, hapticEnabled } = useSettingsStore();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {THEME_IDS.map((id) => {
        const t = getTheme(id, dark);
        const on = id === themeId;
        return (
          <Press
            key={id}
            accessibilityRole="radio"
            aria-checked={on}
            accessibilityLabel={tr('Tema {0}', tr(t.name))}
            onPress={() => {
              setThemeId(id);
              if (hapticEnabled) Haptics.selectionAsync().catch(() => {});
            }}
            style={{ flexGrow: 1, flexBasis: 136, borderRadius: Math.min(c.radius, 18), borderWidth: 2, borderColor: on ? c.primary : c.border, overflow: 'hidden', backgroundColor: c.card }}
          >
            <Preview t={t} />
            <View style={{ padding: 10, gap: 2 }}>
              <Row style={{ gap: 6 }}>
                <T bold style={{ flex: 1 }}>{tr(t.name)}</T>
                {on && <Check size={16} color={c.primary} />}
              </Row>
              <T size={12} muted>{tr(t.desc)}</T>
            </View>
          </Press>
        );
      })}
    </View>
  );
}
