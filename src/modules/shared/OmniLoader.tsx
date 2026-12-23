// src/modules/shared/OmniLoader.tsx
// Static loading screen. The old version ran three infinite reanimated loops
// (logo pulse, text fade, rotating gradient border) for as long as it was visible.
// A loading state does not need motion to communicate.
import React from 'react';
import { View, Text, StyleSheet, Modal } from 'react-native';
import theme from '../../constants/theme';
import { OmniTrackLogo, OmniTrackTypo } from './BrandAssets';

interface OmniLoaderProps {
  visible: boolean;
}

export const OmniLoader = ({ visible }: OmniLoaderProps) => (
  <Modal visible={visible} transparent={false} animationType="none">
    <View style={styles.container}>
      <View style={styles.card}>
        <OmniTrackLogo width={64} height={64} />
        <View style={styles.textWrapper}>
          <OmniTrackTypo width={110} height={26} />
        </View>
        <Text style={styles.loadingText}>MEMUAT</Text>
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.BG,
  },
  card: {
    width: 240,
    paddingVertical: 30,
    borderRadius: 24,
    alignItems: 'center',
    backgroundColor: theme.colors.CARD,
    borderWidth: 1,
    borderColor: theme.colors.BORDER,
  },
  textWrapper: {
    marginTop: 14,
    flexDirection: 'row',
  },
  loadingText: {
    marginTop: 10,
    fontFamily: theme.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 2,
    color: theme.colors.TEXT_TERTIARY,
  },
});
