import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Chips, Input, MoneyInput, Row, Screen, Sheet, T, Toggle } from '../../../src/modules/ui';
import { useFinance } from '../../../src/services/financeData';
import { deleteTransaction, removeRow, saveRow } from '../../../src/services/localDb';
import { flushToSupabase } from '../../../src/services/syncQueue';
import { saveTransfer, transferHint } from '../../../src/services/recurring';
import { BankApps } from '../../../src/modules/shared/BankApps';
import { captureSupported } from '../../../src/services/autoCapture';
import { DEFAULT_WALLET_ID, daysLate } from '../../../src/lib/finance';
import { feeOptions } from '../../../src/lib/fees';
import { ADJUSTMENT } from '../../../src/lib/categories';
import { useSettingsStore } from '../../../src/stores/settingsStore';
import { useTheme } from '../../../src/constants/theme';
import { localDate, newId, rupiah } from '../../../src/lib/format';
import { confirm } from '../../../src/lib/confirm';
import { toast } from '../../../src/lib/toast';
import { WalletBadge, walletOptions } from '../../../src/modules/ui/WalletBadge';
import { tr, trName, useLanguage } from '../../../src/lib/i18n';

export default function Wallets() {
  useLanguage();
  const c = useTheme();
  const { walletChecked, markChecked, transferFees, rememberFee } = useSettingsStore();
  /** Saldo asli yang sedang diketik saat mencocokkan. Null: belum membuka kolomnya. */
  const [actual, setActual] = useState<number | null>(null);
  const { data, reload } = useFinance();
  const [edit, setEdit] = useState<{ id: string; name: string; initial_balance: number; invest: boolean } | null>(null);
  const [apps, setApps] = useState(false);
  const [transfer, setTransfer] = useState<{ from: string; to: string; amount: number; fee: number; onTop: boolean } | null>(null);
  const wallets = data?.wallets ?? [];
  const options = walletOptions(wallets);
  const nameOf = (id: string) => trName(wallets.find((w) => w.id === id)?.name ?? 'Tunai');

  // Porsi tiap dompet hanya dari yang saldonya ada.
  const positive = wallets.reduce((n, w) => n + Math.max(0, data?.balances[w.id] ?? 0), 0);
  const total = wallets.reduce((n, w) => n + (data?.balances[w.id] ?? 0), 0);
  const checkedLabel = (id: string) => {
    const date = walletChecked[id];
    if (!date) return tr('Belum pernah dicek');
    const ago = daysLate(date, localDate());
    return ago <= 0 ? tr('Dicek hari ini') : tr('Dicek {0} hari lalu', ago);
  };
  const stale = (id: string) => !walletChecked[id] || daysLate(walletChecked[id]!, localDate()) > 7;
  const recorded = edit ? data?.balances[edit.id] ?? 0 : 0;

  const reconcile = async () => {
    if (!edit || actual === null) return;
    const before = walletChecked[edit.id] ?? '';
    const wallet = edit.id;
    const diff = actual - recorded;
    markChecked(wallet, localDate());
    if (diff === 0) toast.success(tr('Saldonya sudah cocok.'));
    else {
      const id = newId();
      await saveRow('transactions', { id, type: diff > 0 ? 'income' : 'expense', amount: Math.abs(diff), category: ADJUSTMENT, note: tr('Cocokkan saldo {0}', trName(edit.name)), date: localDate(), wallet_id: wallet });
      toast.saved(tr('Selisih {0} dicatat sebagai penyesuaian.', rupiah(Math.abs(diff))), async () => {
        await deleteTransaction(id);
        markChecked(wallet, before);
      });
    }
    done();
  };

  const done = async () => {
    setActual(null);
    setEdit(null);
    setTransfer(null);
    await reload();
    flushToSupabase();
  };

  const fees = transfer && transfer.from !== transfer.to ? feeOptions(nameOf(transfer.from), nameOf(transfer.to), transferFees[`${transfer.from}>${transfer.to}`]) : [];

  const submitTransfer = async () => {
    if (!transfer) return;
    // saveTransfer memotong biaya dari nominalnya, jadi biaya di luar nominal ditambahkan dulu.
    const { onTop, ...t } = transfer;
    const amount = onTop ? t.amount + t.fee : t.amount;
    if (amount > (data?.balances[transfer.from] ?? 0)) return toast.error(tr('Saldo dompet asal tidak cukup.'));
    try {
      toast.saved(tr('Transfer berhasil tersimpan.'), await saveTransfer({ ...t, amount, date: localDate() }));
      rememberFee(transfer.from, transfer.to, transfer.fee);
      done();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr('Gagal menyimpan.'));
    }
  };

  return (
    <Screen title={tr('Dompet')} back>
      <Card>
        <View style={{ gap: 2 }}>
          <T muted size={12}>{tr('Uang kamu sekarang')}</T>
          <T size={28} display numberOfLines={1}>{rupiah(total)}</T>
        </View>
        {wallets.map((w) => {
          const balance = data?.balances[w.id] ?? 0;
          const share = positive > 0 ? Math.max(0, balance) / positive : 0;
          return (
            <Pressable key={w.id} onPress={() => { setActual(null); setEdit({ id: w.id, name: w.name, initial_balance: w.initial_balance, invest: !!w.invest }); }} style={{ gap: 6, paddingVertical: 4 }}>
              <Row>
                <WalletBadge name={w.name} size={32} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T numberOfLines={1}>{trName(w.name)}{w.invest ? ` · ${tr('Investasi')}` : ''}</T>
                  <T size={11} color={stale(w.id) ? c.amber : c.muted}>{checkedLabel(w.id)}</T>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T bold>{rupiah(balance)}</T>
                  <T muted size={11}>{Math.round(share * 100)}%</T>
                </View>
              </Row>
              <View style={{ height: 4, borderRadius: 2, backgroundColor: `${c.muted}33`, overflow: 'hidden' }}>
                <View style={{ width: `${share * 100}%`, height: 4, backgroundColor: c.primary }} />
              </View>
            </Pressable>
          );
        })}
        <T muted size={12}>{tr('Ketuk dompet untuk mencocokkan saldo, atau mengubah nama dan saldo awalnya.')}</T>
      </Card>
      <Button label={tr('Transfer antar dompet')} disabled={wallets.length < 2} onPress={() => setTransfer({ from: wallets[0]!.id, to: wallets[1]!.id, amount: 0, fee: 0, onTop: true })} />
      {captureSupported && <Button label={tr('Cari bank dan e-wallet di HP ini')} variant="outline" onPress={() => setApps(true)} />}
      <Button label={tr('Tambah dompet (bank, e-wallet)')} variant="outline" onPress={() => setEdit({ id: newId(), name: '', initial_balance: 0, invest: false })} />

      <Sheet visible={apps} title={tr('Bank dan e-wallet')} onClose={() => setApps(false)}>
        <BankApps wallets={wallets} balances={data?.balances ?? {}} onSaved={reload} />
      </Sheet>

      <Sheet visible={!!edit} title={tr('Dompet')} onClose={() => { setActual(null); setEdit(null); }}>
        {edit && (
          <>
            {wallets.some((w) => w.id === edit.id) && (actual === null ? (
              <Button label={tr('Cocokkan saldo')} variant="outline" onPress={() => setActual(Math.max(0, recorded))} />
            ) : (
              <View style={{ gap: 8 }}>
                <T muted size={12}>{tr('Tercatat di OmniTrack: {0}. Buka aplikasi banknya, lalu ketik saldo yang tertulis di sana.', rupiah(recorded))}</T>
                <MoneyInput label={tr('Saldo asli sekarang (Rp)')} value={actual} onChange={setActual} />
                {actual !== recorded && <T size={12} color={c.amber}>{tr(actual < recorded ? 'Selisih {0} akan dicatat sebagai pengeluaran.' : 'Selisih {0} akan dicatat sebagai pemasukan.', rupiah(Math.abs(actual - recorded)))}</T>}
                <Row>
                  <Button label={tr('Cocokkan')} style={{ flex: 1 }} onPress={reconcile} />
                  <Button label={tr('Batal')} variant="outline" style={{ flex: 1 }} onPress={() => setActual(null)} />
                </Row>
                <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} />
              </View>
            ))}
            <Input label={tr('Nama')} placeholder="BCA, GoPay, …" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} maxLength={30} />
            <MoneyInput label={tr('Saldo awal (Rp)')} value={edit.initial_balance} onChange={(initial_balance) => setEdit({ ...edit, initial_balance })} />
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={{ flex: 1 }}>{tr('Dompet investasi atau simpanan')}</T>
              <Toggle label={tr('Dompet investasi atau simpanan')} value={edit.invest} onChange={(invest) => setEdit({ ...edit, invest })} />
            </Row>
            <T muted size={12}>{tr('Tetap masuk saldo total, tetapi tidak dihitung di "Aman dibelanjakan".')}</T>
            <Button label={tr('Simpan')} disabled={!edit.name.trim()} onPress={async () => {
              const before = wallets.find((w) => w.id === edit.id);
              await saveRow('wallets', { ...before, id: edit.id, name: edit.name.trim(), initial_balance: edit.initial_balance, invest: edit.invest ? 1 : 0 });
              toast.saved(tr('Dompet berhasil tersimpan.'), () =>
                before ? saveRow('wallets', { ...before }) : removeRow('wallets', edit.id),
              );
              done();
            }} />
            {edit.id !== DEFAULT_WALLET_ID && wallets.some((w) => w.id === edit.id) && (
              <Button label={tr('Hapus dompet')} variant="danger" onPress={() => confirm(tr('Hapus dompet?'), tr('Transaksinya dipindah ke Tunai. Saldo awal dompet ini tidak ikut dipindah.'), async () => { const old = wallets.find((w) => w.id === edit.id)!; await removeRow('wallets', edit.id); toast.deleted(tr('Dompet {0} berhasil dihapus.', trName(old.name)), () => saveRow('wallets', { ...old })); done(); })} />
            )}
          </>
        )}
      </Sheet>

      <Sheet visible={!!transfer} title={tr('Transfer')} onClose={() => setTransfer(null)}>
        {transfer && (
          <>
            <T muted size={12}>{tr('Dari')}</T>
            <Chips options={options} value={transfer.from} onChange={(from) => setTransfer({ ...transfer, from })} />
            <T muted size={12}>{tr('Ke')}</T>
            <Chips options={options} value={transfer.to} onChange={(to) => setTransfer({ ...transfer, to, onTop: !wallets.find((w) => w.id === to)?.invest })} />
            <MoneyInput label={tr('Nominal (Rp)')} value={transfer.amount} onChange={(amount) => setTransfer({ ...transfer, amount })} />
            <MoneyInput label={tr('Potongan atau biaya admin (Rp)')} value={transfer.fee} onChange={(fee) => setTransfer({ ...transfer, fee })} />
            {fees.length > 0 && (
              <>
                <Chips options={fees.map((f, i) => ({ value: String(i), label: f.label }))} value={String(fees.findIndex((f) => f.amount === transfer.fee))} onChange={(i) => setTransfer({ ...transfer, fee: fees[Number(i)]!.amount })} />
                <T muted size={11}>{tr('Perkiraan biaya. Tarif tiap bank bisa beda, cek di aplikasinya.')}</T>
              </>
            )}
            {transfer.fee > 0 && (
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={{ flex: 1 }}>{tr('Biaya di luar nominal')}</T>
                <Toggle label={tr('Biaya di luar nominal')} value={transfer.onTop} onChange={(onTop) => setTransfer({ ...transfer, onTop })} />
              </Row>
            )}
            {transfer.fee > 0 && transfer.amount > (transfer.onTop ? 0 : transfer.fee) && <T muted size={12}>{transferHint(transfer.amount + (transfer.onTop ? transfer.fee : 0), transfer.fee, nameOf(transfer.from), nameOf(transfer.to))}</T>}
            <Button label={tr('Transfer')} disabled={transfer.amount <= 0} onPress={submitTransfer} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
