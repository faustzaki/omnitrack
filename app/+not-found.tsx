import { Link } from 'expo-router';
import { Screen, T } from '../src/modules/ui';
import { useTheme } from '../src/constants/theme';
import { tr } from '../src/lib/i18n';

export default function NotFoundScreen() {
  const c = useTheme();
  return (
    <Screen title={tr('Halaman tidak ditemukan')}>
      <Link href="/">
        <T color={c.primary}>{tr('Kembali ke beranda')}</T>
      </Link>
    </Screen>
  );
}
