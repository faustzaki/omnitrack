import React, { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../../constants/theme';
import { newId, rupiah } from '../../lib/format';
import { tr } from '../../lib/i18n';
import { toast } from '../../lib/toast';
import { findWallet, installedBanks } from '../../services/autoCapture';
import { removeRow, saveRow } from '../../services/localDb';
import { flushToSupabase } from '../../services/syncQueue';
import type { Wallet } from '../../types';
import { Button, MoneyInput, Row, T } from '../ui';
import { WalletBadge } from '../ui/WalletBadge';

/** Bank dan e-wallet yang terpasang di HP ini, beserta dompetnya di OmniTrack. */
export function BankApps({ wallets, balances, onSaved }: { wallets: Wallet[]; balances: Record<string, number>; onSaved: () => void }) {
  const c = useTheme();
  const [banks] = useState(installedBanks);
  const [adding, setAdding] = useState<string | null>(null);
  const [balance, setBalance] = useState(0);

  const create = async (name: string) => {
    const id = newId();
    await saveRow('wallets', { id, name, initial_balance: balance, invest: 0 });
    setAdding(null);
    toast.saved(tr('Dompet berhasil tersimpan.'), () => removeRow('wallets', id));
    onSaved();
    flushToSupabase();
  };

  if (banks.length === 0) return <T muted size={13}>{tr('Belum ada aplikasi bank atau e-wallet yang dikenali di HP ini.')}</T>;
  return (
    <View style={{ gap: 12 }}>
      <T muted size={12}>{tr('Aplikasi yang terpasang di HP ini. Saldonya tidak bisa dibaca dari sana, jadi isi saldo sekarang sekali saja saat membuat dompet.')}</T>
      {banks.map(({ wallet, apps }) => {
        const own = findWallet({ wallet, app: apps[0]! }, wallets);
        return (
          <View key={wallet} style={{ gap: 10 }}>
            <Row>
              <WalletBadge name={wallet} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T bold numberOfLines={1}>{wallet}</T>
                <T muted size={12} numberOfLines={1}>{own ? tr('Dompet: {0}', own.name) : apps.join(', ')}</T>
              </View>
              {own ? (
                <T bold>{rupiah(balances[own.id] ?? 0)}</T>
              ) : adding !== wallet && (
                <Button label={tr('Buat dompet')} variant="outline" onPress={() => { setBalance(0); setAdding(wallet); }} />
              )}
            </Row>
            {!own && adding === wallet && (
              <View style={{ gap: 10, paddingLeft: 12, borderLeftWidth: 2, borderColor: c.primary }}>
                <MoneyInput label={tr('Saldo {0} sekarang (Rp)', wallet)} value={balance} onChange={setBalance} />
                <Row>
                  <Button label={tr('Simpan')} style={{ flex: 1 }} onPress={() => create(wallet)} />
                  <Button label={tr('Batal')} variant="outline" style={{ flex: 1 }} onPress={() => setAdding(null)} />
                </Row>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}
