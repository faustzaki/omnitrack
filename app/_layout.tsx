// app/_layout.tsx
import '../global.css';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';

import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ThemeProvider, DarkTheme } from '@react-navigation/native';
// react-native imports removed
import { initDB } from '../src/services/localDb';
import NetInfo from '@react-native-community/netinfo';
import { Toaster } from 'sonner-native';
import { toast } from '../src/lib/toast';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useAutoSync } from '../src/services/syncQueue';
import { BottomNav } from '../src/modules/shared/BottomNav';
import * as Notifications from 'expo-notifications';
import { syncSavingReminders } from '../src/services/notificationService';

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
    Inter: Inter_400Regular,
    Inter_Medium: Inter_500Medium,
    Inter_SemiBold: Inter_600SemiBold,
    Inter_Bold: Inter_700Bold,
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
        <BottomSheetModalProvider>
          <StatusBar style="light" />
          {Platform.OS !== 'web' && (
            <Toaster 
              theme="dark" 
              toastOptions={{
                style: {
                  backgroundColor: 'rgba(20, 20, 20, 0.95)',
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.08)',
                },
                titleStyle: {
                  color: '#FFFFFF',
                  fontWeight: '600',
                  fontSize: 14,
                },
                descriptionStyle: {
                  color: 'rgba(255,255,255,0.60)',
                  fontSize: 12,
                }
              }} 
            />
          )}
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
        </BottomSheetModalProvider>
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}
