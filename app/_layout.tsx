import '../global.css';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ThemeProvider, DarkTheme, DefaultTheme } from '@react-navigation/native';
import NetInfo from '@react-native-community/netinfo';
import { Toaster } from 'sonner-native';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Notifications from 'expo-notifications';
import { initDB } from '../src/services/localDb';
import { useAutoSync } from '../src/services/syncQueue';
import { loadFinance } from '../src/services/financeData';
import { syncRecurringReminders, syncSavingReminders } from '../src/services/notificationService';
import { BottomNav } from '../src/modules/shared/BottomNav';
import { SideNav } from '../src/modules/shared/SideNav';
import { useLayout } from '../src/lib/layout';
import { toast } from '../src/lib/toast';
import { useTheme } from '../src/constants/theme';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export default function RootLayout() {
  const c = useTheme();
  const { desktop } = useLayout();
  const [loaded] = useFonts({
    Inter: Inter_400Regular,
    Inter_Medium: Inter_500Medium,
    Inter_SemiBold: Inter_600SemiBold,
    Inter_Bold: Inter_700Bold,
  });
  const [ready, setReady] = useState(false);
  const wasOffline = useRef(false);

  useAutoSync();

  useEffect(() => {
    initDB()
      .then(async () => {
        setReady(true);
        // Jadwalkan ulang pengingat setelah tabel siap.
        await syncSavingReminders();
        await syncRecurringReminders((await loadFinance()).recurring);
      })
      .catch((err) => {
        console.error('Failed to initialize DB:', err);
        setReady(true);
      });
  }, []);

  useEffect(
    () =>
      NetInfo.addEventListener((state) => {
        const offline = state.isConnected === false;
        if (offline && !wasOffline.current) toast.info('Mode offline: data disimpan di HP.');
        else if (!offline && wasOffline.current) toast.success('Kembali online.');
        wasOffline.current = offline;
      }),
    [],
  );

  if (!loaded || !ready) return null;

  const base = c.dark ? DarkTheme : DefaultTheme;

  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: c.bg } }}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg, flexDirection: desktop ? 'row' : 'column' }}>
        <StatusBar style={c.dark ? 'light' : 'dark'} />
        {desktop && <SideNav />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'none' }} />
        </View>
        {!desktop && <BottomNav />}
        {Platform.OS !== 'web' && <Toaster theme={c.dark ? 'dark' : 'light'} />}
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}
