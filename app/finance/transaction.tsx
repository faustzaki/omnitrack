import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Camera, Image as ImageIcon } from '../../src/modules/ui/icons';
import { Button, Card, Chips, Columns, DateField, Input, MoneyInput, Press, Row, Screen, Sheet, T, toOptions } from '../../src/modules/ui';
import { useTheme } from '../../src/constants/theme';
import { useFinance } from '../../src/services/financeData';
import { deleteTransaction, insertTransaction } from '../../src/services/localDb';
import { walletOptions } from '../../src/modules/ui/WalletBadge';
import { flushToSupabase } from '../../src/services/syncQueue';
import { scanReceipt } from '../../src/services/aiService';
import { DEFAULT_WALLET_ID, parseQuickAdd } from '../../src/lib/finance';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, localDate, newId } from '../../src/lib/format';
import { toast } from '../../src/lib/toast';
import { useCompact } from '../../src/lib/layout';

type Draft = { type: 'expense' | 'income'; amount: number; category: string; note: string; date: string; wallet: string };
const empty = (): Draft => ({ type: 'expense', amount: 0, category: 'Makanan', note: '', date: localDate(), wallet: DEFAULT_WALLET_ID });

export default function AddTransaction() {
  const c = useTheme();
  const router = useRouter();
  const { scan } = useLocalSearchParams<{ scan?: string }>();
  const { data } = useFinance();
  const [draft, setDraft] = useState<Draft>(empty);
  const [quick, setQuick] = useState('');
  const compact = useCompact();
  const [popup, setPopup] = useState<'scan' | 'detail' | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const runScan = useCallback(async (camera: boolean) => {
    try {
      const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return toast.error('Izin kamera/galeri dibutuhkan untuk scan struk.');
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, base64: true };
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.assets?.[0];
      if (result.canceled || !asset?.base64) return;
      setScanning(true);
      const r = await scanReceipt(asset.base64, asset.mimeType || 'image/jpeg');
      set({ type: 'expense', ...r });
      toast.success('Struk terbaca. Cek dulu sebelum disimpan.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal membaca struk.');
    } finally {
      setScanning(false);
    }
  }, []);

  // Tombol "Scan struk" di beranda langsung membuka kamera.
  const handled = useRef<string>(undefined);
  useEffect(() => {
    if (scan && handled.current !== scan) {
      handled.current = scan;
      runScan(true);
    }
  }, [scan, runScan]);

  const applyQuick = () => {
    const parsed = parseQuickAdd(quick);
    if (!parsed) return toast.error('Sertakan nominal, contoh: "makan siang 25rb".');
    set(parsed);
    setQuick('');
  };

  const save = async () => {
    if (saving) return;
    if (draft.amount <= 0) return toast.error('Nominal belum diisi.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) return toast.error('Format tanggal YYYY-MM-DD.');
    setSaving(true);
    try {
      const id = newId();
      await insertTransaction({ id, user_id: 'default-user', type: draft.type, amount: draft.amount, category: draft.category, note: draft.note.trim() || null, date: draft.date, wallet_id: draft.wallet });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.saved('Transaksi berhasil tersimpan.', () => deleteTransaction(id));
      setDraft(empty());
      flushToSupabase();
      router.navigate('/');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal menyimpan.');
    } finally {
      setSaving(false);
    }
  };

  const categories = draft.type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  const walletName = data?.wallets.find((w) => w.id === draft.wallet)?.name ?? 'Dompet';

  if (compact) {
    return (
      <Screen
        title="Catat"
        maxWidth={480}
        right={
          scanning ? (
            <ActivityIndicator color={c.primary} />
          ) : (
            <Press accessibilityLabel="Scan struk" hitSlop={12} onPress={() => setPopup('scan')}>
              <Camera size={22} color={c.text} />
            </Press>
          )
        }
      >
        <Input accessibilityLabel="Catat cepat" placeholder='Catat cepat: "kopi 18rb"' value={quick} onChangeText={setQuick} onSubmitEditing={applyQuick} returnKeyType="done" />
        {quick.length > 0 && <Button label="Isi form" variant="outline" onPress={applyQuick} />}

        <Card>
          <Chips options={[{ value: 'expense', label: 'Pengeluaran' }, { value: 'income', label: 'Pemasukan' }]} value={draft.type} onChange={(type) => set({ type, category: type === 'expense' ? 'Makanan' : 'Gaji' })} />
          <MoneyInput label="Nominal (Rp)" value={draft.amount} onChange={(amount) => set({ amount })} />
          <Chips options={toOptions(categories)} value={draft.category} onChange={(category) => set({ category })} />
          <Press accessibilityLabel="Detail" onPress={() => setPopup('detail')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
            <T muted size={13} numberOfLines={1} style={{ flex: 1 }}>{walletName} · {draft.date}{draft.note ? ` · ${draft.note}` : ''}</T>
            <T bold size={13} color={c.primary}>Ubah</T>
          </Press>
          <Button label="Simpan" onPress={save} disabled={saving || scanning} />
        </Card>

        <Sheet visible={popup === 'scan'} title="Scan struk" onClose={() => setPopup(null)}>
          <Button label="Kamera" icon={<Camera size={18} color={c.onPrimary} />} onPress={() => { setPopup(null); runScan(true); }} />
          <Button label="Galeri" variant="outline" icon={<ImageIcon size={18} color={c.text} />} onPress={() => { setPopup(null); runScan(false); }} />
          <T muted size={12}>Foto struk dikirim ke Google Gemini untuk dibaca.</T>
        </Sheet>

        <Sheet visible={popup === 'detail'} title="Detail" onClose={() => setPopup(null)}>
          <T size={12} muted>Dompet</T>
          <Chips options={walletOptions(data?.wallets ?? [])} value={draft.wallet} onChange={(wallet) => set({ wallet })} />
          <DateField label="Tanggal" value={draft.date} onChange={(date) => set({ date })} />
          <Input label="Catatan" value={draft.note} onChangeText={(note) => set({ note })} maxLength={150} />
          <Button label="Selesai" onPress={() => setPopup(null)} />
        </Sheet>
      </Screen>
    );
  }

  return (
    <Screen title="Catat transaksi" wide>
      <Columns
        left={<>
      <Card>
        <T bold>Scan struk</T>
        {scanning ? (
          <Row>
            <ActivityIndicator color={c.primary} />
            <T muted>Membaca struk…</T>
          </Row>
        ) : (
          <Row>
            <Button label="Kamera" style={{ flex: 1 }} icon={<Camera size={18} color={c.onPrimary} />} onPress={() => runScan(true)} />
            <Button label="Galeri" variant="outline" style={{ flex: 1 }} icon={<ImageIcon size={18} color={c.text} />} onPress={() => runScan(false)} />
          </Row>
        )}
        <T muted size={12}>Foto struk dikirim ke Google Gemini untuk dibaca.</T>
      </Card>

      <Card>
        <Input label="Catat cepat (bisa offline)" placeholder='Contoh: "kopi 18rb" atau "gaji 3jt"' value={quick} onChangeText={setQuick} onSubmitEditing={applyQuick} returnKeyType="done" />
        {quick.length > 0 && <Button label="Isi form" variant="outline" onPress={applyQuick} />}
      </Card>
        </>}
        right={
      <Card>
        <Chips options={[{ value: 'expense', label: 'Pengeluaran' }, { value: 'income', label: 'Pemasukan' }]} value={draft.type} onChange={(type) => set({ type, category: type === 'expense' ? 'Makanan' : 'Gaji' })} />
        <MoneyInput label="Nominal (Rp)" value={draft.amount} onChange={(amount) => set({ amount })} />
        <T size={12} muted>Kategori</T>
        <Chips options={toOptions(categories)} value={draft.category} onChange={(category) => set({ category })} />
        <T size={12} muted>Dompet</T>
        <Chips options={walletOptions(data?.wallets ?? [])} value={draft.wallet} onChange={(wallet) => set({ wallet })} />
        <DateField label="Tanggal" value={draft.date} onChange={(date) => set({ date })} />
        <Input label="Catatan" value={draft.note} onChangeText={(note) => set({ note })} maxLength={150} />
        <Button label="Simpan" onPress={save} disabled={saving || scanning} />
      </Card>
        }
      />
    </Screen>
  );
}
