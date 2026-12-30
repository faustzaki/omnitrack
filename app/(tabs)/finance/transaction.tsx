import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Camera, Image as ImageIcon, Mic } from '../../../src/modules/ui/icons';
import { Button, Card, Chips, Columns, DateField, Input, MoneyInput, Press, Row, Screen, Sheet, T } from '../../../src/modules/ui';
import { useTheme } from '../../../src/constants/theme';
import { useFinance } from '../../../src/services/financeData';
import { deleteTransaction, insertTransaction } from '../../../src/services/localDb';
import { walletOptions } from '../../../src/modules/ui/WalletBadge';
import { flushToSupabase } from '../../../src/services/syncQueue';
import { scanReceipt } from '../../../src/services/aiService';
import { DEFAULT_WALLET_ID, parseQuickAdd } from '../../../src/lib/finance';
import { localDate, newId } from '../../../src/lib/format';
import { categoriesFor, resolveCategory } from '../../../src/lib/categories';
import { CategoryPicker } from '../../../src/modules/shared/CategoryPicker';
import { toast } from '../../../src/lib/toast';
import { useCompact } from '../../../src/lib/layout';
import { dismissDrafts, useCapture, walletFor } from '../../../src/services/autoCapture';
import { native } from '../../../src/services/native';
import { english, tr, trName } from '../../../src/lib/i18n';

type Draft = { type: 'expense' | 'income'; amount: number; category: string; custom: string; note: string; date: string; wallet: string };
const empty = (): Draft => ({ type: 'expense', amount: 0, category: 'Makanan', custom: '', note: '', date: localDate(), wallet: DEFAULT_WALLET_ID });

export default function AddTransaction() {
  const c = useTheme();
  const router = useRouter();
  const { scan, voice, detected } = useLocalSearchParams<{ scan?: string; voice?: string; detected?: string }>();
  const { data } = useFinance();
  const [draft, setDraft] = useState<Draft>(empty);
  /** Id draf dari notifikasi bank yang sedang diubah. */
  const [source, setSource] = useState<string | null>(null);
  const [quick, setQuick] = useState('');
  const compact = useCompact();
  const [popup, setPopup] = useState<'scan' | 'detail' | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  // Layar ini tetap hidup, jadi tanggal form kosong disegarkan supaya tidak tertinggal di hari kemarin.
  useFocusEffect(
    useCallback(() => {
      setDraft((d) => (d.amount || d.note ? d : { ...d, date: localDate() }));
    }, []),
  );

  const runScan = useCallback(async (camera: boolean) => {
    try {
      const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return toast.error(tr('Izin kamera/galeri dibutuhkan untuk scan struk.'));
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, base64: true };
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.assets?.[0];
      if (result.canceled || !asset?.base64) return;
      setScanning(true);
      const r = await scanReceipt(asset.base64, asset.mimeType || 'image/jpeg');
      set({ type: 'expense', ...r });
      toast.success(tr('Struk terbaca. Cek dulu sebelum disimpan.'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('Gagal membaca struk.'));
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

  const listen = useCallback(async () => {
    if (!native) return;
    try {
      const text = await native.listen(english() ? 'en-US' : 'id-ID', tr('Contoh: makan siang dua puluh lima ribu'));
      if (!text) return;
      const parsed = parseQuickAdd(text);
      if (!parsed) {
        setQuick(text);
        return toast.error(tr('Nominalnya belum terdengar. Lengkapi lalu isi form.'));
      }
      set(parsed);
      toast.success(tr('Terdengar: "{0}". Cek dulu sebelum disimpan.', text));
    } catch {
      toast.error(tr('HP ini belum punya pengenal suara. Pasang atau aktifkan aplikasi Google.'));
    }
  }, []);

  // Tombol mikrofon di widget. Parameternya dihapus supaya ketukan berikutnya terbaca lagi.
  useEffect(() => {
    if (!voice) return;
    router.setParams({ voice: undefined });
    listen();
  }, [voice, listen, router]);

  // "Ubah" pada transaksi yang terdeteksi.
  useEffect(() => {
    if (!detected || !data) return;
    router.setParams({ detected: undefined });
    const d = useCapture.getState().drafts.find((x) => x.id === detected);
    if (!d || d.type === 'transfer') return;
    setSource(d.id);
    setDraft({ type: d.type, amount: d.amount, category: d.category, custom: '', note: d.note, date: localDate(new Date(d.time)), wallet: walletFor(d, data.wallets) });
  }, [detected, data, router]);

  // Drafnya sudah disimpan atau diabaikan dari beranda: isian yang tersisa akan tercatat dua kali.
  const gone = useCapture((x) => !!source && !x.drafts.some((d) => d.id === source));
  useEffect(() => {
    if (!gone) return;
    setSource(null);
    setDraft(empty());
  }, [gone]);

  const mic = native && (
    <Press accessibilityLabel={tr('Catat lewat suara')} onPress={listen} style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: c.control, borderWidth: c.borderWidth, borderColor: c.border, backgroundColor: c.card }}>
      <Mic size={20} color={c.primary} />
    </Press>
  );

  const applyQuick = () => {
    const parsed = parseQuickAdd(quick);
    if (!parsed) return toast.error(tr('Sertakan nominal, contoh: "makan siang 25rb".'));
    set(parsed);
    setQuick('');
  };

  const save = async () => {
    if (saving) return;
    if (draft.amount <= 0) return toast.error(tr('Nominal belum diisi.'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) return toast.error(tr('Format tanggal YYYY-MM-DD.'));
    setSaving(true);
    try {
      const id = newId();
      await insertTransaction({ id, user_id: 'default-user', type: draft.type, amount: draft.amount, category: resolveCategory(draft.category, draft.custom, categories), note: draft.note.trim() || null, date: draft.date, wallet_id: draft.wallet });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.saved(tr('Transaksi berhasil tersimpan.'), () => deleteTransaction(id));
      const done = useCapture.getState().drafts.filter((d) => d.id === source);
      if (done.length) dismissDrafts(done);
      setSource(null);
      setDraft(empty());
      flushToSupabase();
      router.navigate('/');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('Gagal menyimpan.'));
    } finally {
      setSaving(false);
    }
  };

  const categories = categoriesFor(draft.type, data?.txs);
  const picker = <CategoryPicker options={categories} value={draft.category} onChange={(category) => set({ category })} custom={draft.custom} onCustom={(custom) => set({ custom })} />;

  const walletName = trName(data?.wallets.find((w) => w.id === draft.wallet)?.name ?? tr('Dompet'));

  if (compact) {
    return (
      <Screen
        title={tr('Catat')}
        maxWidth={480}
        right={
          scanning ? (
            <ActivityIndicator color={c.primary} />
          ) : (
            <Press accessibilityLabel={tr('Scan struk')} hitSlop={12} onPress={() => setPopup('scan')}>
              <Camera size={22} color={c.text} />
            </Press>
          )
        }
      >
        <Row>
          <View style={{ flex: 1 }}>
            <Input accessibilityLabel={tr('Catat cepat')} placeholder={tr('Catat cepat: "kopi 18rb"')} value={quick} onChangeText={setQuick} onSubmitEditing={applyQuick} returnKeyType="done" />
          </View>
          {mic}
        </Row>
        {quick.length > 0 && <Button label={tr('Isi form')} variant="outline" onPress={applyQuick} />}

        <Card>
          <Chips options={[{ value: 'expense', label: tr('Pengeluaran') }, { value: 'income', label: tr('Pemasukan') }]} value={draft.type} onChange={(type) => set({ type, category: type === 'expense' ? 'Makanan' : 'Gaji' })} />
          <MoneyInput label={tr('Nominal (Rp)')} value={draft.amount} onChange={(amount) => set({ amount })} />
          {picker}
          <Press accessibilityLabel={tr('Detail')} onPress={() => setPopup('detail')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
            <T muted size={13} numberOfLines={1} style={{ flex: 1 }}>{walletName} · {draft.date}{draft.note ? ` · ${draft.note}` : ''}</T>
            <T bold size={13} color={c.primary}>{tr('Ubah')}</T>
          </Press>
          <Button label={tr('Simpan')} onPress={save} disabled={saving || scanning} />
        </Card>

        <Sheet visible={popup === 'scan'} title={tr('Scan struk')} onClose={() => setPopup(null)}>
          <Button label={tr('Kamera')} icon={<Camera size={18} color={c.onPrimary} />} onPress={() => { setPopup(null); runScan(true); }} />
          <Button label={tr('Galeri')} variant="outline" icon={<ImageIcon size={18} color={c.text} />} onPress={() => { setPopup(null); runScan(false); }} />
          <T muted size={12}>{tr('Foto struk dikirim ke Google Gemini untuk dibaca.')}</T>
        </Sheet>

        <Sheet visible={popup === 'detail'} title={tr('Detail')} onClose={() => setPopup(null)}>
          <T size={12} muted>{tr('Dompet')}</T>
          <Chips options={walletOptions(data?.wallets ?? [])} value={draft.wallet} onChange={(wallet) => set({ wallet })} />
          <DateField label={tr('Tanggal')} value={draft.date} onChange={(date) => set({ date })} />
          <Input label={tr('Catatan')} value={draft.note} onChangeText={(note) => set({ note })} maxLength={150} />
          <Button label={tr('Selesai')} onPress={() => setPopup(null)} />
        </Sheet>
      </Screen>
    );
  }

  return (
    <Screen title={tr('Catat transaksi')} wide>
      <Columns
        left={<>
      <Card>
        <T bold>{tr('Scan struk')}</T>
        {scanning ? (
          <Row>
            <ActivityIndicator color={c.primary} />
            <T muted>{tr('Membaca struk…')}</T>
          </Row>
        ) : (
          <Row>
            <Button label={tr('Kamera')} style={{ flex: 1 }} icon={<Camera size={18} color={c.onPrimary} />} onPress={() => runScan(true)} />
            <Button label={tr('Galeri')} variant="outline" style={{ flex: 1 }} icon={<ImageIcon size={18} color={c.text} />} onPress={() => runScan(false)} />
          </Row>
        )}
        <T muted size={12}>{tr('Foto struk dikirim ke Google Gemini untuk dibaca.')}</T>
      </Card>

      <Card>
        <Row style={{ alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Input label={tr('Catat cepat (bisa offline)')} placeholder={tr('Contoh: "kopi 18rb" atau "gaji 3jt"')} value={quick} onChangeText={setQuick} onSubmitEditing={applyQuick} returnKeyType="done" />
          </View>
          {mic}
        </Row>
        {quick.length > 0 && <Button label={tr('Isi form')} variant="outline" onPress={applyQuick} />}
      </Card>
        </>}
        right={
      <Card>
        <Chips options={[{ value: 'expense', label: tr('Pengeluaran') }, { value: 'income', label: tr('Pemasukan') }]} value={draft.type} onChange={(type) => set({ type, category: type === 'expense' ? 'Makanan' : 'Gaji' })} />
        <MoneyInput label={tr('Nominal (Rp)')} value={draft.amount} onChange={(amount) => set({ amount })} />
        <T size={12} muted>{tr('Kategori')}</T>
        {picker}
        <T size={12} muted>{tr('Dompet')}</T>
        <Chips options={walletOptions(data?.wallets ?? [])} value={draft.wallet} onChange={(wallet) => set({ wallet })} />
        <DateField label={tr('Tanggal')} value={draft.date} onChange={(date) => set({ date })} />
        <Input label={tr('Catatan')} value={draft.note} onChangeText={(note) => set({ note })} maxLength={150} />
        <Button label={tr('Simpan')} onPress={save} disabled={saving || scanning} />
      </Card>
        }
      />
    </Screen>
  );
}
