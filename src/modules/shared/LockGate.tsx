import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, View } from 'react-native';
import { useTheme } from '../../constants/theme';
import { tr } from '../../lib/i18n';
import { lockSupported, unlock } from '../../services/appLock';
import { useSettingsStore } from '../../stores/settingsStore';
import { Button, T } from '../ui';
import { Fingerprint } from '../ui/icons';
import { Logo } from '../ui/Logo';

/** Kembali dalam waktu ini tidak diminta membuka kunci lagi. */
const GRACE_MS = 60_000;

/** Menutup aplikasi sampai pemiliknya membuka kunci. Dipasang setelah setelan selesai dibaca. */
export function LockGate({ children }: { children: React.ReactNode }) {
  const enabled = useSettingsStore((s) => s.appLock) && lockSupported;
  const [locked, setLocked] = useState(enabled);
  // Saat baru dibuka isinya belum digambar sama sekali; setelah itu cukup ditutup supaya isian tidak hilang.
  const [opened, setOpened] = useState(!enabled);
  const left = useRef(0);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') left.current = Date.now();
      else if (state === 'active' && left.current) {
        if (useSettingsStore.getState().appLock && lockSupported && Date.now() - left.current > GRACE_MS) setLocked(true);
        left.current = 0;
      }
    });
    return () => sub.remove();
  }, []);

  const onUnlock = useCallback(() => {
    setLocked(false);
    setOpened(true);
  }, []);

  if (!opened) return <LockScreen onUnlock={onUnlock} />;
  return (
    <>
      {children}
      {locked && (
        <Modal visible animationType="none" onRequestClose={() => {}}>
          <LockScreen onUnlock={onUnlock} />
        </Modal>
      )}
    </>
  );
}

function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const c = useTheme();
  const busy = useRef(false);
  const ask = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (await unlock()) onUnlock();
    } catch (error) {
      console.error(error);
    } finally {
      busy.current = false;
    }
  }, [onUnlock]);

  useEffect(() => { ask(); }, [ask]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32, backgroundColor: c.bg }}>
      <Logo size={56} />
      <T size={24} title>{tr('OmniTrack terkunci')}</T>
      <Button label={tr('Buka kunci')} icon={<Fingerprint size={18} color={c.onPrimary} />} onPress={ask} />
    </View>
  );
}
