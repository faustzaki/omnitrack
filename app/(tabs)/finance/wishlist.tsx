import React, { useCallback, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Button, Card, Chips, Empty, Grid, Input, MoneyInput, Press, Row, Screen, Sheet, T } from '../../../src/modules/ui';
import { Heart } from '../../../src/modules/ui/icons';
import { walletOptions } from '../../../src/modules/ui/WalletBadge';
import { useTheme } from '../../../src/constants/theme';
import { DEFAULT_WALLET_ID } from '../../../src/lib/finance';
import { localDate, newId, rupiah } from '../../../src/lib/format';
import { confirm } from '../../../src/lib/confirm';
import { tr } from '../../../src/lib/i18n';
import { findUrl, shopName, titleFromUrl } from '../../../src/lib/shopPage';
import { toast } from '../../../src/lib/toast';
import { loadFinance, useFinance } from '../../../src/services/financeData';
import { deleteSavingGoal, deleteTransaction, removeRow, saveRow } from '../../../src/services/localDb';
import { flushToSupabase } from '../../../src/services/syncQueue';
import { readShop, refreshPrices } from '../../../src/services/wishlist';
import type { WishItem } from '../../../src/types';

type Draft = { id: string | null; title: string; url: string; price: number; note: string; image: string | null; checked_at: string | null };
type DbRow = Parameters<typeof saveRow>[1];
const EMPTY: Draft = { id: null, title: '', url: '', price: 0, note: '', image: null, checked_at: null };

export default function Wishlist() {
  const c = useTheme();
  const { data, reload } = useFinance();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [buying, setBuying] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');
  const latest = useRef('');
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);

  const items = [...(data?.wishlist ?? [])].sort((a, b) => a.bought - b.bought || b.created_at.localeCompare(a.created_at));
  const open = items.filter((w) => !w.bought);
  const view = items.find((w) => w.id === viewing);

  // Harga yang sudah lebih dari 12 jam dicek lagi sendiri saat halaman ini dibuka.
  useFocusEffect(useCallback(() => {
    loadFinance().then((d) => refreshPrices(d.wishlist)).catch(console.error);
  }, []));

  const done = async () => {
    setDraft(null);
    setViewing(null);
    setBuying(null);
    await reload();
    flushToSupabase();
  };

  const detect = async (text: string) => {
    const url = findUrl(text);
    latest.current = url;
    setMessage('');
    setChecking(!!url);
    if (!url) return;
    const page = await readShop(url);
    if (latest.current !== url) return; // tautannya sudah diganti
    setChecking(false);
    setDraft((d) => d && { ...d, url, title: d.title || page?.title || titleFromUrl(url), price: page?.price || d.price, image: page?.image ?? null, checked_at: new Date().toISOString() });
    setMessage(page?.price ? tr('Harga di {0}: {1}', shopName(url), rupiah(page.price)) : tr('{0} tidak memberi harganya. Isi manual ya.', shopName(url)));
  };

  const edit = (d: Draft) => {
    clearTimeout(typing.current);
    latest.current = d.url;
    setChecking(false);
    setMessage('');
    setDraft(d);
  };

  const save = async () => {
    if (!draft) return;
    const old = items.find((w) => w.id === draft.id);
    const id = draft.id ?? newId();
    await saveRow('wishlist', {
      ...(old as unknown as DbRow), id, title: draft.title.trim(), url: findUrl(draft.url) || null, price: draft.price, note: draft.note.trim() || null, image: draft.image, checked_at: draft.checked_at,
      old_price: old && old.url === draft.url && old.price !== draft.price && old.price > 0 ? old.price : old?.old_price ?? null, bought: old?.bought ?? 0,
    });
    toast.saved(tr('Wishlist berhasil tersimpan.'), () => (old ? saveRow('wishlist', old as unknown as DbRow) : removeRow('wishlist', id)));
    done();
  };

  const recheck = async () => {
    setChecking(true);
    const read = await refreshPrices(open, true);
    setChecking(false);
    if (read) toast.success(tr('{0} harga diperbarui.', read));
    else toast.error(tr('Belum ada harga yang bisa dibaca dari tokonya.'));
  };

  const remove = (w: WishItem) =>
    confirm(tr('Hapus dari wishlist?'), w.title, async () => {
      await removeRow('wishlist', w.id);
      toast.deleted(tr('{0} berhasil dihapus.', w.title), () => saveRow('wishlist', w as unknown as DbRow));
      done();
    });

  const buy = async (w: WishItem, wallet: string) => {
    const id = newId();
    await saveRow('transactions', { id, type: 'expense', amount: w.price, category: 'Belanja', note: w.title.slice(0, 120), date: localDate(), wallet_id: wallet });
    await saveRow('wishlist', { ...w, bought: 1 } as unknown as DbRow);
    toast.saved(tr('Pembelian tercatat di Riwayat.'), async () => {
      await deleteTransaction(id);
      await saveRow('wishlist', w as unknown as DbRow);
    });
    done();
  };

  const saveFor = async (w: WishItem) => {
    const id = newId();
    await saveRow('saving_goals', { id, title: w.title.slice(0, 60), target_amount: w.price, source: 'Cash', target_date: null, frequency: null, notes: w.url });
    toast.saved(tr('Target tabungan dibuat.'), () => deleteSavingGoal(id));
    done();
  };

  const picture = (w: { image: string | null }, size: number) => (
    <View style={{ width: size, height: size, borderRadius: Math.min(c.control, 12), overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: c.field, borderWidth: c.print ? c.borderWidth : 0, borderColor: c.border }}>
      <Heart size={size * 0.4} color={c.muted} />
      {w.image && <Image source={{ uri: w.image }} resizeMode="cover" style={{ position: 'absolute', width: size, height: size }} />}
    </View>
  );
  const change = (w: WishItem) => {
    const diff = w.old_price ? w.price - w.old_price : 0;
    return diff !== 0 && <T bold size={12} color={diff < 0 ? c.green : c.red}>{diff < 0 ? tr('Turun {0}', rupiah(-diff)) : tr('Naik {0}', rupiah(diff))}</T>;
  };

  return (
    <Screen title={tr('Wishlist')} back wide>
      {open.length > 0 && (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <T muted size={12}>{tr('Total {0} barang', open.length)}</T>
              <T size={24} display>{rupiah(open.reduce((n, w) => n + w.price, 0))}</T>
            </View>
            {open.some((w) => w.url) && <Button label={checking && !draft ? tr('Mengecek…') : tr('Cek harga')} variant="outline" disabled={checking} onPress={recheck} />}
          </Row>
        </Card>
      )}
      <Button label={tr('Tambah wishlist')} onPress={() => edit(EMPTY)} />
      <Grid>
        {items.map((w) => (
          <Card key={w.id} style={{ opacity: w.bought ? 0.6 : 1 }}>
            <Press accessibilityLabel={tr('Lihat detail {0}', w.title)} onPress={() => setViewing(w.id)}>
              <Row style={{ gap: 12 }}>
                {picture(w, 60)}
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <T numberOfLines={2}>{w.title}</T>
                  <T bold>{w.price ? rupiah(w.price) : tr('Harga belum diisi')}</T>
                  {w.bought ? <T muted size={12}>{tr('Sudah dibeli')}</T> : change(w) || (w.url && <T muted size={12} numberOfLines={1}>{shopName(w.url)}</T>)}
                </View>
              </Row>
            </Press>
          </Card>
        ))}
      </Grid>
      {items.length === 0 && <Card><Empty text={tr('Belum ada wishlist. Tempel tautan barang yang kamu incar.')} /></Card>}

      <Sheet visible={!!view && !draft} title={buying ? tr('Bayar dari') : tr('Detail')} onClose={() => { setViewing(null); setBuying(null); }}>
        {view && (buying ? (
          <>
            <T>{view.title}</T>
            <T bold size={18}>{rupiah(view.price)}</T>
            <Chips options={walletOptions(data?.wallets ?? [])} value={buying} onChange={setBuying} />
            <Button label={tr('Catat pembelian')} onPress={() => buy(view, buying)} />
            <Button label={tr('Kembali')} variant="outline" onPress={() => setBuying(null)} />
          </>
        ) : (
          <>
            <Row style={{ gap: 14, alignItems: 'flex-start' }}>
              {picture(view, 88)}
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <T bold>{view.title}</T>
                <T bold size={18}>{view.price ? rupiah(view.price) : tr('Harga belum diisi')}</T>
                {change(view)}
              </View>
            </Row>
            {view.note && <T muted>{view.note}</T>}
            {view.checked_at && <T muted size={12}>{tr('Terakhir dicek {0}', localDate(new Date(view.checked_at)))}</T>}
            {view.url && <Button label={tr('Buka di {0}', shopName(view.url))} variant="outline" onPress={() => WebBrowser.openBrowserAsync(view.url!)} />}
            {!view.bought && view.price > 0 && (
              <>
                <Button label={tr('Sudah dibeli')} onPress={() => setBuying(DEFAULT_WALLET_ID)} />
                <Button label={tr('Jadikan target tabungan')} variant="outline" onPress={() => saveFor(view)} />
              </>
            )}
            <Row>
              <Button label={tr('Ubah')} variant="outline" style={{ flex: 1 }} onPress={() => edit({ ...view, url: view.url ?? '', note: view.note ?? '' })} />
              <Button label={tr('Hapus')} variant="danger" style={{ flex: 1 }} onPress={() => remove(view)} />
            </Row>
          </>
        ))}
      </Sheet>

      <Sheet visible={!!draft} title={draft?.id ? tr('Ubah wishlist') : tr('Wishlist baru')} onClose={() => setDraft(null)}>
        {draft && (
          <>
            <Input label={tr('Tautan toko (opsional)')} placeholder="https://www.tokopedia.com/…" value={draft.url} onChangeText={(url) => { setDraft({ ...draft, url }); clearTimeout(typing.current); typing.current = setTimeout(() => detect(url), 600); }} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            {(checking || !!message) && <T muted size={12}>{checking ? tr('Membaca harga dari tokonya…') : message}</T>}
            <Input label={tr('Nama barang')} value={draft.title} onChangeText={(title) => setDraft({ ...draft, title })} maxLength={120} />
            <MoneyInput label={tr('Harga (Rp)')} value={draft.price} onChange={(price) => setDraft({ ...draft, price })} />
            <Input label={tr('Catatan')} placeholder={tr('Warna, ukuran, alasan pengen, …')} value={draft.note} onChangeText={(note) => setDraft({ ...draft, note })} maxLength={200} />
            <Button label={tr('Simpan')} disabled={!draft.title.trim()} onPress={save} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
