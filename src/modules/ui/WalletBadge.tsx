import React from 'react';
import { View } from 'react-native';
import { trName } from '../../lib/i18n';
import { Banknote, Landmark, Smartphone, Wallet, type IconType } from './icons';

// Ikon umum berwarna, bukan logo resmi bank atau e-wallet.
const RULES: [RegExp, IconType, string][] = [
  [/tunai|cash/i, Banknote, '#2E8B57'],
  [/bca/i, Landmark, '#0A5CA8'],
  [/gopay/i, Smartphone, '#008FB3'],
  [/mandiri|bni|bri|bsi|jago|bank/i, Landmark, '#3A4E8C'],
  [/ovo/i, Smartphone, '#5B2A86'],
  [/dana|shopee|linkaja|e-?wallet/i, Smartphone, '#2B6FD6'],
];

export function WalletBadge({ name, size = 22 }: { name: string; size?: number }) {
  const [, Icon, color] = RULES.find(([re]) => re.test(name)) ?? [null, Wallet, '#6B6470'];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: color }}>
      <Icon size={size * 0.6} color="#FFFFFF" />
    </View>
  );
}

export const walletOptions = (wallets: { id: string; name: string }[]) => wallets.map((w) => ({ value: w.id, label: trName(w.name), icon: <WalletBadge name={w.name} /> }));
