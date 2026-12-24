import { Tabs } from 'expo-router';

// Semua layar ada di sini, bukan di Stack: tiap layar cukup dibuat sekali dan dipakai lagi.
// Di Stack, router.navigate menumpuk salinan baru setiap kali pindah menu.
export default function TabLayout() {
  return <Tabs backBehavior="history" tabBar={() => null} screenOptions={{ headerShown: false, freezeOnBlur: true }} />;
}
