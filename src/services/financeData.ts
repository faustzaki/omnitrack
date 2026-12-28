import { useCallback, useEffect, useState } from 'react';
import { useToast } from '../lib/toast';
import { useFocusEffect } from '@react-navigation/native';
import { getDataVersion, getGrabLogsByUser, getSavingGoalsWithCurrentAmount, getSavingRecordsByUser, getTransactionsByUser, listRows } from './localDb';
import { DEFAULT_WALLET_ID, walletBalances } from '../lib/finance';
import { localDate } from '../lib/format';
import type { Budget, Recurring, Transfer, Wallet, WishItem } from '../types';

const USER = 'default-user';

async function readFinance() {
  const [txs, grabLogs, goals, records, custom, transfers, budgets, recurring, wishlist] = await Promise.all([
    getTransactionsByUser(USER),
    getGrabLogsByUser(USER),
    getSavingGoalsWithCurrentAmount(USER),
    getSavingRecordsByUser(USER),
    listRows<Wallet>('wallets'),
    listRows<Transfer>('transfers'),
    listRows<Budget>('budgets'),
    listRows<Recurring>('recurring'),
    listRows<WishItem>('wishlist'),
  ]);
  const cash = custom.find((w) => w.id === DEFAULT_WALLET_ID) ?? ({ id: DEFAULT_WALLET_ID, name: 'Tunai', initial_balance: 0 } as Wallet);
  const wallets = [cash, ...custom.filter((w) => w.id !== DEFAULT_WALLET_ID)];
  const saved = records.reduce((s, r) => s + r.amount, 0);
  const grabProfit = grabLogs.reduce((s, g) => s + g.total_profit, 0);
  const balances = walletBalances(wallets, txs, transfers, { grabProfit, saved });
  const balance = Object.values(balances).reduce((s, n) => s + n, 0);
  return { txs, grabLogs, goals, records, wallets, transfers, budgets, recurring, wishlist, balances, balance, saved };
}

export type Finance = Awaited<ReturnType<typeof readFinance>>;

let cache: { key: string; data: Finance } | null = null;

/** Objek yang sama dikembalikan selama database tidak berubah, jadi layar tidak digambar ulang. */
export async function loadFinance(): Promise<Finance> {
  // Dibaca sebelum data, supaya tulisan yang masuk di tengah jalan tetap terbaca berikutnya.
  const key = `${localDate()} ${await getDataVersion()}`; // tanggal ikut: "hari ini" berganti di tengah malam
  if (cache?.key !== key) cache = { key, data: await readFinance() };
  return cache.data;
}

/** Memuat ulang data setiap kali layar mendapat fokus. */
export function useFinance() {
  const [data, setData] = useState<Finance | null>(cache?.data ?? null);
  const reload = useCallback(async () => {
    try {
      setData(await loadFinance());
    } catch (error) {
      console.error('Failed to load finance data:', error);
    }
  }, []);
  const version = useToast((s) => s.version);
  useEffect(() => {
    if (version) reload();
  }, [version, reload]);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  return { data, reload };
}
