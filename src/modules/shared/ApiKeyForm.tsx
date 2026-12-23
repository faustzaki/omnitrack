import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useTheme } from '../../constants/theme';
import { confirm } from '../../lib/confirm';
import { checkApiKey, hasBuiltInKey, loadApiKey, saveApiKey, useApiKey, type KeyCheck } from '../../services/gemini';
import { Button, Input, Press, Row, T } from '../ui';
import { Check, CircleAlert } from '../ui/icons';

/** Isi, cek, dan hapus API key Gemini milik pengguna. */
export function ApiKeyForm() {
  const c = useTheme();
  const saved = useApiKey((s) => s.key);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<KeyCheck | null>(null);
  const typed = draft.replace(/\s/g, '');

  useEffect(() => { loadApiKey(); }, []);

  const check = async () => {
    setBusy(true);
    setResult(null);
    try {
      const r = await checkApiKey(typed);
      // Key yang dikenali Gemini tetap disimpan walau kuotanya sedang habis.
      if (typed && (r.status === 'ok' || r.status === 'limited')) {
        await saveApiKey(typed);
        setDraft('');
        r.message = `Key tersimpan. ${r.message}`;
      }
      setResult(r);
    } catch {
      setResult({ status: 'bad', message: 'Key gagal disimpan di perangkat ini.' });
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    confirm('Hapus API key?', hasBuiltInKey ? 'Aplikasi kembali memakai key bawaan.' : 'Fitur AI berhenti sampai kamu mengisi key lagi.', async () => {
      await saveApiKey('');
      setResult(null);
    });

  const tone = result && { ok: c.green, limited: c.amber, offline: c.amber, bad: c.red }[result.status];
  const Icon = result?.status === 'ok' ? Check : CircleAlert;

  return (
    <View style={{ gap: 10 }}>
      <Input
        label="API key Gemini"
        value={draft}
        onChangeText={(v) => { setDraft(v); setResult(null); }}
        placeholder={saved ? `Tersimpan, berakhiran ${saved.slice(-4)}` : 'Tempel key dari AI Studio'}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
      />
      <T muted size={12}>{saved ? 'Chat memakai key milikmu, tersimpan di perangkat ini saja.' : hasBuiltInKey ? 'Chat memakai key bawaan aplikasi.' : 'Belum ada key, jadi fitur AI belum bisa dipakai.'}</T>
      <Row>
        <Button label={busy ? 'Mengecek…' : typed ? 'Cek dan simpan' : 'Cek key aktif'} disabled={busy} icon={busy ? <ActivityIndicator size="small" color={c.onPrimary} /> : undefined} style={{ flex: 1 }} onPress={check} />
        {!!saved && <Button label="Hapus" variant="danger" disabled={busy} onPress={remove} />}
      </Row>
      {result && tone && (
        <Row style={{ alignItems: 'flex-start', gap: 8 }}>
          <Icon size={17} color={tone} />
          <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
            <T size={13} color={tone}>{result.message}</T>
          </View>
        </Row>
      )}
      <Press accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync('https://aistudio.google.com/apikey')} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
        <T size={13} bold color={c.primary}>Buat key di AI Studio</T>
      </Press>
    </View>
  );
}
