import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { SchibstedGrotesk_400Regular } from '@expo-google-fonts/schibsted-grotesk/400Regular';
import { SchibstedGrotesk_500Medium } from '@expo-google-fonts/schibsted-grotesk/500Medium';
import { SchibstedGrotesk_600SemiBold } from '@expo-google-fonts/schibsted-grotesk/600SemiBold';
import { SchibstedGrotesk_700Bold } from '@expo-google-fonts/schibsted-grotesk/700Bold';
import { SpaceGrotesk_400Regular } from '@expo-google-fonts/space-grotesk/400Regular';
import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk/500Medium';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { ArchivoBlack_400Regular } from '@expo-google-fonts/archivo-black/400Regular';
import { Newsreader_500Medium } from '@expo-google-fonts/newsreader/500Medium';
import { InterTight_400Regular } from '@expo-google-fonts/inter-tight/400Regular';
import { InterTight_500Medium } from '@expo-google-fonts/inter-tight/500Medium';
import { InterTight_600SemiBold } from '@expo-google-fonts/inter-tight/600SemiBold';
import { BodoniModa_500Medium } from '@expo-google-fonts/bodoni-moda/500Medium';
import { PinyonScript_400Regular } from '@expo-google-fonts/pinyon-script/400Regular';
import { PixelifySans_500Medium } from '@expo-google-fonts/pixelify-sans/500Medium';
import { UncialAntiqua_400Regular } from '@expo-google-fonts/uncial-antiqua/400Regular';
import { UnifrakturCook_700Bold } from '@expo-google-fonts/unifrakturcook/700Bold';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ThemeProvider, DarkTheme, DefaultTheme } from '@react-navigation/native';
import NetInfo from '@react-native-community/netinfo';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Notifications from 'expo-notifications';
import { initDB, removeSampleData } from '../src/services/localDb';
import { checkOnLaunch } from '../src/services/appUpdate';
import { refreshCapture } from '../src/services/autoCapture';
import { syncWidget } from '../src/services/widget';
import { LockGate } from '../src/modules/shared/LockGate';
import { flushToSupabase, useAutoSync } from '../src/services/syncQueue';
import { loadFinance } from '../src/services/financeData';
import { syncRecurringReminders, syncSavingReminders } from '../src/services/notificationService';
import { BottomNav } from '../src/modules/shared/BottomNav';
import { Dock } from '../src/modules/shared/Dock';
import { SideNav } from '../src/modules/shared/SideNav';
import { useCompact, useLayout } from '../src/lib/layout';
import { toast } from '../src/lib/toast';
import { useTheme } from '../src/constants/theme';
import { ToastHost } from '../src/modules/ui/ToastHost';
import { ConfirmHost } from '../src/modules/ui/ConfirmHost';
import { WebScrollbar } from '../src/modules/ui/WebScrollbar';
import { useSettingsStore } from '../src/stores/settingsStore';
import { tr } from '../src/lib/i18n';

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
  const compact = useCompact();
  const sidebar = desktop && !compact;
  const [loaded, fontError] = useFonts({
    Inter: Inter_400Regular,
    Inter_Medium: Inter_500Medium,
    Inter_SemiBold: Inter_600SemiBold,
    Inter_Bold: Inter_700Bold,
    Schibsted: SchibstedGrotesk_400Regular,
    Schibsted_Medium: SchibstedGrotesk_500Medium,
    Schibsted_SemiBold: SchibstedGrotesk_600SemiBold,
    Schibsted_Bold: SchibstedGrotesk_700Bold,
    Grotesk: SpaceGrotesk_400Regular,
    Grotesk_Medium: SpaceGrotesk_500Medium,
    Grotesk_Bold: SpaceGrotesk_700Bold,
    Newsreader: Newsreader_500Medium,
    Fraunces: Fraunces_600SemiBold,
    Archivo: ArchivoBlack_400Regular,
    Tight: InterTight_400Regular,
    Tight_Medium: InterTight_500Medium,
    Tight_SemiBold: InterTight_600SemiBold,
    Bodoni: BodoniModa_500Medium,
    Pinyon: PinyonScript_400Regular,
    Piksel: PixelifySans_500Medium,
    Uncial: UncialAntiqua_400Regular,
    Fraktur: UnifrakturCook_700Bold,
  });
  const [ready, setReady] = useState(false);
  const wasOffline = useRef(false);

  useAutoSync();

  useEffect(() => {
    // Setelan dibaca dulu supaya tema tidak berkedip saat aplikasi dibuka.
    Promise.all([initDB(), useSettingsStore.persist.rehydrate()])
      .then(async () => {
        await removeSampleData().catch(console.error);
        setReady(true);
        checkOnLaunch();
        // Jadwalkan ulang pengingat setelah tabel siap.
        await syncSavingReminders();
        refreshCapture();
        const data = await loadFinance();
        syncWidget(data);
        await syncRecurringReminders(data.recurring);
        flushToSupabase();
      })
      .catch((err) => {
        console.error('Failed to initialize DB:', err);
        setReady(true);
      });
  }, []);

  // Notifikasi bank dibaca saat kembali ke aplikasi; widget disegarkan saat ditinggalkan.
  useEffect(() => {
    if (!ready) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshCapture();
        checkOnLaunch();
      }
      else if (state === 'background') loadFinance().then(syncWidget).catch(console.error);
    });
    return () => sub.remove();
  }, [ready]);

  useEffect(
    () =>
      NetInfo.addEventListener((state) => {
        const offline = state.isConnected === false;
        if (offline && !wasOffline.current) toast.info(tr('Mode offline: data disimpan di HP.'));
        else if (!offline && wasOffline.current) toast.success(tr('Kembali online.'));
        wasOffline.current = offline;
      }),
    [],
  );

  if ((!loaded && !fontError) || !ready) return null;

  const base = c.dark ? DarkTheme : DefaultTheme;

  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: c.bg } }}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg, flexDirection: sidebar ? 'row' : 'column' }}>
        <StatusBar style={c.dark ? 'light' : 'dark'} />
        <LockGate>
        {sidebar && <SideNav />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'none' }} />
        </View>
        {compact ? <Dock /> : !desktop && <BottomNav />}
        <WebScrollbar />
        <ToastHost />
        <ConfirmHost />
        </LockGate>
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}
