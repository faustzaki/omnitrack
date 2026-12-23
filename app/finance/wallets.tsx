import React, { useState } from 'react';
import { Pressable } from 'react-native';
import { Button, Card, Chips, Input, MoneyInput, Row, Screen, Sheet, T } from '../../src/modules/ui';
import { useFinance } from '../../src/services/financeData';
import { removeRow, saveRow } from '../../src/services/localDb';
import { flushToSupabase } from '../../src/services/syncQueue';
import { DEFAULT_WALLET_ID } from '../../src/lib/finance';
import { localDate, newId } from '../../src/lib/format';
import { confirm } from '../../src/lib/confirm';
import { usePrivacy } from '../../src/lib/privacy';
import { toast } from '../../src/lib/toast';
import { WalletBadge, walletOptions } from '../../src/modules/ui/WalletBadge';

export default function Wallets() {
  const { data, reload } = useFinance();
  const { money } = usePrivacy();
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
    if (transfer.from === transfer.to) return toast.error('Dompet asal dan tujuan harus beda.');
    if (transfer.amount > (data?.balances[transfer.from] ?? 0)) return toast.error('Saldo dompet asal tidak cukup.');
    const id = newId();
    await saveRow('transfers', { id, from_wallet_id: transfer.from, to_wallet_id: transfer.to, amount: transfer.amount, date: localDate() });
    toast.saved('Transfer berhasil tersimpan.', () => removeRow('transfers', id));
    done();
  };

  return (
    <Screen title="Dompet" back>
      <Card>
        {wallets.map((w) => (
          <Pressable key={w.id} onPress={() => setEdit({ id: w.id, name: w.name, initial_balance: w.initial_balance })}>
            <Row style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
              <Row>
                <WalletBadge name={w.name} size={32} />
                <T>{w.name}</T>
              </Row>
              <T bold>{money(data?.balances[w.id] ?? 0)}</T>
            </Row>
          </Pressable>
        ))}
        <T muted size={12}>Ketuk dompet untuk mengubah nama atau saldo awal.</T>
      </Card>
      <Button label="Transfer antar dompet" disabled={wallets.length < 2} onPress={() => setTransfer({ from: wallets[0]!.id, to: wallets[1]!.id, amount: 0 })} />
      <Button label="Tambah dompet (bank, e-wallet)" variant="outline" onPress={() => setEdit({ id: newId(), name: '', initial_balance: 0 })} />

      <Sheet visible={!!edit} title="Dompet" onClose={() => setEdit(null)}>
        {edit && (
          <>
            <Input label="Nama" placeholder="BCA, GoPay, …" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} maxLength={30} />
            <MoneyInput label="Saldo awal (Rp)" value={edit.initial_balance} onChange={(initial_balance) => setEdit({ ...edit, initial_balance })} />
            <Button label="Simpan" disabled={!edit.name.trim()} onPress={async () => {
              const before = wallets.find((w) => w.id === edit.id);
              await saveRow('wallets', { id: edit.id, name: edit.name.trim(), initial_balance: edit.initial_balance });
              toast.saved('Dompet berhasil tersimpan.', () =>
                before ? saveRow('wallets', { id: before.id, name: before.name, initial_balance: before.initial_balance }) : removeRow('wallets', edit.id),
              );
              done();
            }} />
            {edit.id !== DEFAULT_WALLET_ID && wallets.some((w) => w.id === edit.id) && (
              <Button label="Hapus dompet" variant="danger" onPress={() => confirm('Hapus dompet?', 'Transaksinya dipindah ke Tunai. Saldo awal dompet ini tidak ikut dipindah.', async () => { await removeRow('wallets', edit.id); done(); })} />
            )}
          </>
        )}
      </Sheet>

      <Sheet visible={!!transfer} title="Transfer" onClose={() => setTransfer(null)}>
        {transfer && (
          <>
            <T muted size={12}>Dari</T>
            <Chips options={options} value={transfer.from} onChange={(from) => setTransfer({ ...transfer, from })} />
            <T muted size={12}>Ke</T>
            <Chips options={options} value={transfer.to} onChange={(to) => setTransfer({ ...transfer, to })} />
            <MoneyInput label="Nominal (Rp)" value={transfer.amount} onChange={(amount) => setTransfer({ ...transfer, amount })} />
            <Button label="Transfer" disabled={transfer.amount <= 0} onPress={saveTransfer} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
