import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useTheme } from '../../constants/theme';

/** Batang gulir tipis berwarna tema untuk layar desktop. Tidak berpengaruh di HP. */
export function WebScrollbar() {
  const c = useTheme();
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = document.createElement('style');
    // Lebar minimal sama dengan titik tata letak desktop di useLayout.
    el.textContent = `@media (min-width: 960px) {
  ::-webkit-scrollbar { width: 12px; height: 12px; }
  ::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }
  ::-webkit-scrollbar-thumb { min-height: 48px; border: 3px solid transparent; border-radius: 99px; background: ${c.muted}80 content-box; }
  ::-webkit-scrollbar-thumb:hover { background: ${c.primary} content-box; }
  @supports not selector(::-webkit-scrollbar) { * { scrollbar-width: thin; scrollbar-color: ${c.muted}80 transparent; } }
}`;
    document.head.appendChild(el);
    return () => el.remove();
  }, [c.muted, c.primary]);
  return null;
}
