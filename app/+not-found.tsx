import { Link } from 'expo-router';
import { Screen, T } from '../src/modules/ui';
import { useTheme } from '../src/constants/theme';

export default function NotFoundScreen() {
  const c = useTheme();
  return (
    <Screen title="Halaman tidak ditemukan">
      <Link href="/">
        <T color={c.primary}>Kembali ke beranda</T>
      </Link>
    </Screen>
  );
}
