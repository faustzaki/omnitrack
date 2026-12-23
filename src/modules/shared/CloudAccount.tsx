import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useTheme } from '../../constants/theme';
import { confirm } from '../../lib/confirm';
import { tr } from '../../lib/i18n';
import { loadCloudUser, signIn, signOut, signUp, useCloudUser, type AccountResult } from '../../services/cloudAccount';
import { useDatabase } from '../../services/supabase';
import { Button, Input, Row, T } from '../ui';
import { Check, CircleAlert, User } from '../ui/icons';

/** Masuk ke akun di database pengguna. Data baru disinkronkan setelah masuk. */
export function CloudAccount({ onSynced }: { onSynced: () => void }) {
  const c = useTheme();
  const user = useCloudUser((s) => s.email);
  const url = useDatabase((s) => s.url);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'in' | 'up' | null>(null);
  const [result, setResult] = useState<AccountResult | null>(null);

  useEffect(() => { loadCloudUser(); }, [url]);

  const run = async (kind: 'in' | 'up') => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setResult({ ok: false, message: tr('Tulis emailmu dengan benar.') });
    if (password.length < 8) return setResult({ ok: false, message: tr('Kata sandi minimal 8 karakter.') });
    setBusy(kind);
    setResult(null);
    try {
      const r = await (kind === 'in' ? signIn : signUp)(email.trim(), password);
      setResult(r);
      if (useCloudUser.getState().email) setPassword('');
      onSynced();
    } catch {
      setResult({ ok: false, message: tr('Database tidak bisa dihubungi. Periksa internetmu.') });
    } finally {
      setBusy(null);
    }
  };

  const tone = result?.ok ? c.green : c.red;
  const Icon = result?.ok ? Check : CircleAlert;
  const spinner = <ActivityIndicator size="small" color={c.onPrimary} />;

  return (
    <View style={{ gap: 10 }}>
      {user ? (
        <Row>
          <User size={19} color={c.primary} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T muted size={12}>{tr('Masuk sebagai')}</T>
            <T bold numberOfLines={1}>{user}</T>
          </View>
          <Button label={tr('Keluar akun')} variant="outline" onPress={() => confirm(tr('Keluar dari akun?'), tr('Data di HP tetap ada, hanya berhenti disinkronkan.'), async () => { await signOut(); setResult(null); }, { yes: tr('Keluar akun'), danger: false })} />
        </Row>
      ) : (
        <>
          <T muted size={12}>{tr('Masuk supaya datamu terkunci untukmu dan bisa dipulihkan di HP lain.')}</T>
          <Input label={tr('Email')} value={email} onChangeText={(v) => { setEmail(v); setResult(null); }} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" />
          <Input label={tr('Kata sandi')} value={password} onChangeText={(v) => { setPassword(v); setResult(null); }} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="password" />
          <Row>
            <Button label={tr('Masuk akun')} disabled={!!busy} icon={busy === 'in' ? spinner : undefined} style={{ flex: 1 }} onPress={() => run('in')} />
            <Button label={tr('Daftar')} variant="outline" disabled={!!busy} icon={busy === 'up' ? <ActivityIndicator size="small" color={c.text} /> : undefined} style={{ flex: 1 }} onPress={() => run('up')} />
          </Row>
        </>
      )}
      {result && (
        <Row style={{ alignItems: 'flex-start', gap: 8 }}>
          <Icon size={17} color={tone} />
          <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
            <T size={13} color={tone}>{result.message}</T>
          </View>
        </Row>
      )}
    </View>
  );
}
