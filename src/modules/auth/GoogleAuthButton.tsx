import React, { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, ViewStyle, StyleProp } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import * as Haptics from 'expo-haptics';
import { supabase } from '../../services/supabase';
import { GlassCard } from '../shared/GlassCard';
import theme from '../../constants/theme';

WebBrowser.maybeCompleteAuthSession();

interface GoogleAuthButtonProps {
  style?: StyleProp<ViewStyle>;
}

export const GoogleAuthButton: React.FC<GoogleAuthButtonProps> = ({ style }) => {
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || '', // Make sure to define this in your env
  });

  useEffect(() => {
    if (response?.type === 'success') {
      const { id_token } = response.params;
      
      if (id_token) {
        supabase.auth.signInWithIdToken({
          provider: 'google',
          token: id_token,
        });
      }
    }
  }, [response]);

  const handlePress = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    promptAsync();
  };

  return (
    <TouchableOpacity 
      onPress={handlePress} 
      disabled={!request} 
      style={[styles.touchable, style]}
      activeOpacity={0.8}
    >
      <GlassCard style={styles.card}>
        <Text style={styles.text}>Masuk dengan Google</Text>
      </GlassCard>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  touchable: {
    width: '100%',
  },
  card: {
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: theme.colors.TEXT_PRIMARY,
    fontSize: theme.fontSize.md,
    fontFamily: 'PlusJakartaSans-SemiBold', // Ensure font is loaded via expo-font in your app entry
  },
});
