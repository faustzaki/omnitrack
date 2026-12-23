import React from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { SavingGoalForm } from '../../src/modules/finance/SavingGoalForm';
import { FadeInView } from '../../src/modules/shared/FadeInView';
import theme, { useThemeColors } from '../../src/constants/theme';
import { ScreenGradient } from '../../src/modules/shared/ScreenGradient';

export default function SavingScreen() {
  const colors = useThemeColors();
  const styles = getStyles(colors);
  const insets = useSafeAreaInsets();

  return (
    <ScreenGradient style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      <FadeInView>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 16 }]}>
          <Text style={styles.headerTitle}>Nabung</Text>
          <Text style={styles.headerSub}>Target & progres</Text>
        </View>
      </FadeInView>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 220 }]}>
          <FadeInView delay={70}>
            <SavingGoalForm />
          </FadeInView>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenGradient>
  );
}

const getStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.BORDER,
  },
  headerTitle: {
    fontSize: 30,
    fontFamily: theme.fonts.displayBold,
    color: colors.TEXT_PRIMARY,
    letterSpacing: -0.5,
  },
  headerSub: {
    fontSize: theme.fontSize.xs,
    color: colors.TEXT_TERTIARY,
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  scroll: { padding: theme.spacing.lg, paddingBottom: 180 },
});

