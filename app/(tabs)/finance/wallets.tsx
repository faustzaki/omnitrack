import React, { useState } from 'react';
import { Pressable } from 'react-native';
import { Button, Card, Chips, Input, MoneyInput, Row, Screen, Sheet, T } from '../../../src/modules/ui';
import { useFinance } from '../../../src/services/financeData';
import { removeRow, saveRow } from '../../../src/services/localDb';
import { flushToSupabase } from '../../../src/services/syncQueue';
import { DEFAULT_WALLET_ID } from '../../../src/lib/finance';
import { localDate, newId, rupiah } from '../../../src/lib/format';
import { confirm } from '../../../src/lib/confirm';
import { toast } from '../../../src/lib/toast';
import { WalletBadge, walletOptions } from '../../../src/modules/ui/WalletBadge';
import { tr, trName, useLanguage } from '../../../src/lib/i18n';

export default function Wallets() {
  useLanguage();
  const { data, reload } = useFinance();
  const [edit, setEdit] = useState<{ id: string; name: string; initial_balance: number } | null>(null);
  const [transfer, setTransfer] = useState<{ from: string; to: string; amount: number } | null>(null);
  const wallets = data?.wallets ?? [];
  const options = walletOptions(wallets);

  const done = async () => {
    setEdit(null);
    setTransfer(null);
    await reload();
    flushToSupabase();
  };

  const saveTransfer = async () => {
    if (!transfer) return;
    if (transfer.from === transfer.to) return toast.error(tr('Dompet asal dan tujuan harus beda.'));
    if (transfer.amount > (data?.balances[transfer.from] ?? 0)) return toast.error(tr('Saldo dompet asal tidak cukup.'));
    const id = newId();
    await saveRow('transfers', { id, from_wallet_id: transfer.from, to_wallet_id: transfer.to, amount: transfer.amount, date: localDate() });
    toast.saved(tr('Transfer berhasil tersimpan.'), () => removeRow('transfers', id));
    done();
  };

  return (
    <Screen title={tr('Dompet')} back>
      <Card>
        {wallets.map((w) => (
          <Pressable key={w.id} onPress={() => setEdit({ id: w.id, name: w.name, initial_balance: w.initial_balance })}>
            <Row style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
              <Row>
                <WalletBadge name={w.name} size={32} />
                <T>{trName(w.name)}</T>
              </Row>
              <T bold>{rupiah(data?.balances[w.id] ?? 0)}</T>
            </Row>
          </Pressable>
        ))}
        <T muted size={12}>{tr('Ketuk dompet untuk mengubah nama atau saldo awal.')}</T>
      </Card>
      <Button label={tr('Transfer antar dompet')} disabled={wallets.length < 2} onPress={() => setTransfer({ from: wallets[0]!.id, to: wallets[1]!.id, amount: 0 })} />
      <Button label={tr('Tambah dompet (bank, e-wallet)')} variant="outline" onPress={() => setEdit({ id: newId(), name: '', initial_balance: 0 })} />

      <Sheet visible={!!edit} title={tr('Dompet')} onClose={() => setEdit(null)}>
        {edit && (
          <>
            <Input label={tr('Nama')} placeholder="BCA, GoPay, …" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} maxLength={30} />
            <MoneyInput label={tr('Saldo awal (Rp)')} value={edit.initial_balance} onChange={(initial_balance) => setEdit({ ...edit, initial_balance })} />
            <Button label={tr('Simpan')} disabled={!edit.name.trim()} onPress={async () => {
              const before = wallets.find((w) => w.id === edit.id);
              await saveRow('wallets', { id: edit.id, name: edit.name.trim(), initial_balance: edit.initial_balance });
              toast.saved(tr('Dompet berhasil tersimpan.'), () =>
                before ? saveRow('wallets', { id: before.id, name: before.name, initial_balance: before.initial_balance }) : removeRow('wallets', edit.id),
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
            <Chips options={options} value={transfer.to} onChange={(to) => setTransfer({ ...transfer, to })} />
            <MoneyInput label={tr('Nominal (Rp)')} value={transfer.amount} onChange={(amount) => setTransfer({ ...transfer, amount })} />
            <Button label={tr('Transfer')} disabled={transfer.amount <= 0} onPress={saveTransfer} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
