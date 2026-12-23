import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useTheme } from '../../constants/theme';
import { confirm } from '../../lib/confirm';
import { tr } from '../../lib/i18n';
import { checkDatabase, cleanUrl, hasBuiltInDatabase, loadDatabase, saveDatabase, useDatabase, type DatabaseCheck } from '../../services/supabase';
import { Button, Input, Press, Row, T } from '../ui';
import { Check, CircleAlert } from '../ui/icons';

const SQL_URL = 'https://github.com/faustzaki/omnitrack/blob/v1.2.0/supabase/schema.sql';

/** Menyambungkan aplikasi ke proyek Supabase milik pengguna. */
export function DatabaseForm({ onConnected }: { onConnected: () => void }) {
  const c = useTheme();
  const saved = useDatabase((s) => s.url);
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DatabaseCheck | null>(null);
  const typed = !!(url.trim() || key.trim());

  useEffect(() => { loadDatabase(); }, []);

  const check = async () => {
    setBusy(true);
    setResult(null);
    try {
      const next = { url: cleanUrl(url), key: key.replace(/\s/g, '') };
      const r = await checkDatabase(typed ? next : undefined);
      if (typed && r.status === 'ok') {
        await saveDatabase(next.url, next.key);
        setUrl('');
        setKey('');
      }
      setResult(r);
      if (r.status === 'ok') onConnected();
    } catch {
      setResult({ status: 'bad', message: tr('Database gagal disimpan di perangkat ini.') });
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    confirm(tr('Putuskan database?'), tr('Data di HP dan di cloud tidak dihapus, hanya berhenti disinkronkan.'), async () => {
      await saveDatabase('', '');
      setResult(null);
    }, { yes: tr('Putuskan') });

  const tone = result && { ok: c.green, schema: c.amber, offline: c.amber, bad: c.red }[result.status];
  const Icon = result?.status === 'ok' ? Check : CircleAlert;
  const link = (label: string, to: string) => (
    <Press accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(to)} style={{ paddingVertical: 4 }}>
      <T size={13} bold color={c.primary}>{label}</T>
    </Press>
  );

  return (
    <View style={{ gap: 10 }}>
      <Input label={tr('Alamat proyek Supabase')} value={url} onChangeText={(v) => { setUrl(v); setResult(null); }} placeholder={saved ? saved.replace('https://', '') : 'https://….supabase.co'} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      <Input label={tr('Kunci anon atau publishable')} value={key} onChangeText={(v) => { setKey(v); setResult(null); }} placeholder={saved ? tr('Tersimpan di perangkat ini') : ''} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" />
      <Row>
        <Button label={busy ? tr('Mengecek…') : typed ? tr('Cek dan sambungkan') : tr('Cek database')} disabled={busy || (!typed && !saved && !hasBuiltInDatabase)} icon={busy ? <ActivityIndicator size="small" color={c.onPrimary} /> : undefined} style={{ flex: 1 }} onPress={check} />
        {!!saved && <Button label={tr('Putuskan')} variant="danger" disabled={busy} onPress={remove} />}
      </Row>
      {result && tone && (
        <Row style={{ alignItems: 'flex-start', gap: 8 }}>
          <Icon size={17} color={tone} />
          <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
            <T size={13} color={tone}>{result.message}</T>
          </View>
        </Row>
      )}
      <Row style={{ gap: 18, flexWrap: 'wrap' }}>
        {link(tr('Buka Supabase'), 'https://supabase.com/dashboard/projects')}
        {link(tr('SQL untuk membuat tabel'), SQL_URL)}
      </Row>
    </View>
  );
}
