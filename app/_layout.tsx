// app/_layout.tsx
import '../global.css';
import { useFonts } from 'expo-font';
import { SpaceGrotesk_400Regular, SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { NunitoSans_400Regular, NunitoSans_500Medium, NunitoSans_600SemiBold, NunitoSans_700Bold } from '@expo-google-fonts/nunito-sans';
import { Stack } from 'expo-router';

import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ThemeProvider, DarkTheme } from '@react-navigation/native';
// react-native imports removed
import { initDB } from '../src/services/localDb';
import NetInfo from '@react-native-community/netinfo';
import { toast } from '../src/lib/toast';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useAutoSync } from '../src/services/syncQueue';
import { BottomNav } from '../src/modules/shared/BottomNav';
import * as Notifications from 'expo-notifications';
import { syncSavingReminders } from '../src/services/notificationService';
import { ToastHost } from '../src/modules/shared/ToastHost';

Notifications.setNotificationHandler({
  handleNotification: async () => {
    return {
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    };
  },
});

const CustomTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: '#050505',
  },
};



export default function RootLayout() {
  const [loaded] = useFonts({
    // Orbit brand: Space Grotesk for display, Nunito Sans for body (see src/constants/theme.ts FONTS)
    SpaceGrotesk: SpaceGrotesk_400Regular,
    SpaceGrotesk_Medium: SpaceGrotesk_500Medium,
    SpaceGrotesk_SemiBold: SpaceGrotesk_600SemiBold,
    SpaceGrotesk_Bold: SpaceGrotesk_700Bold,
    NunitoSans: NunitoSans_400Regular,
    NunitoSans_Medium: NunitoSans_500Medium,
    NunitoSans_SemiBold: NunitoSans_600SemiBold,
    NunitoSans_Bold: NunitoSans_700Bold,
  });

  const [dbInitialized, setDbInitialized] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  useAutoSync();

  useEffect(() => {
    async function setupNotifications() {
      // Sync dynamic saving reminders
      await syncSavingReminders();
    }
    setupNotifications();
  }, []);

  useEffect(() => {
    if (loaded) {
      initDB().then(() => {
        setDbInitialized(true);
      }).catch((err) => {
        console.error('Failed to initialize DB:', err);
        setDbInitialized(true);
      });
    }
  }, [loaded]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const offline = state.isConnected === false;
      if (offline && !isOffline) {
        toast.error('Mode Offline: Sekarang kamu mode offline, data disimpan ke local');
      } else if (!offline && isOffline) {
        toast.success('Kembali Online: Koneksi internet terhubung kembali.');
      }
      setIsOffline(offline);
    });
    return () => unsubscribe();
  }, [isOffline]);

  if (!loaded || !dbInitialized) {
    return null;
  }

  return (
    <ThemeProvider value={CustomTheme}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#050505' }}>
          <StatusBar style="light" />
          <ToastHost />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: '#050505' },
              animation: 'none',
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          </Stack>
          <BottomNav />
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}
