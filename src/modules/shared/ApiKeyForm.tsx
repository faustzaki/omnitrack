import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useTheme } from '../../constants/theme';
import { confirm } from '../../lib/confirm';
import { checkApiKey, hasBuiltInKey, loadApiKey, saveApiKey, useApiKey, type KeyCheck } from '../../services/gemini';
import { Button, Input, Press, Row, T } from '../ui';
import { Check, CircleAlert } from '../ui/icons';
import { tr } from '../../lib/i18n';
import { Connected } from './Connected';

/** Isi, cek, dan hapus API key Gemini milik pengguna. */
export function ApiKeyForm() {
  const c = useTheme();
  const saved = useApiKey((s) => s.key);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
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
        setEditing(false);
        r.message = tr('Key tersimpan. {0}', r.message);
      }
      setResult(r);
    } catch {
      setResult({ status: 'bad', message: tr('Key gagal disimpan di perangkat ini.') });
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    confirm(tr('Hapus API key?'), hasBuiltInKey ? tr('Aplikasi kembali memakai key bawaan.') : tr('Fitur AI berhenti sampai kamu mengisi key lagi.'), async () => {
      await saveApiKey('');
      setEditing(false);
      setResult(null);
    });

  const tone = result && { ok: c.green, limited: c.amber, offline: c.amber, bad: c.red }[result.status];
  const Icon = result?.status === 'ok' ? Check : CircleAlert;

  return (
    <View style={{ gap: 10 }}>
      {!!saved && <Connected title={tr('API key Gemini')} detail={tr('Tersimpan di perangkat ini, berakhiran {0}', saved.slice(-4))} />}
      {(!saved || editing) && <Input
        label={saved ? tr('API key baru') : tr('API key Gemini')}
        value={draft}
        onChangeText={(v) => { setDraft(v); setResult(null); }}
        placeholder={tr('Tempel key dari AI Studio')}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
      />}
      {!saved && <T muted size={12}>{hasBuiltInKey ? tr('Chat memakai key bawaan aplikasi.') : tr('Belum ada key, jadi fitur AI belum bisa dipakai.')}</T>}
      <Row>
        <Button label={busy ? tr('Mengecek…') : typed ? tr('Cek dan simpan') : tr('Cek key aktif')} disabled={busy} icon={busy ? <ActivityIndicator size="small" color={c.onPrimary} /> : undefined} style={{ flex: 1 }} onPress={check} />
        {!!saved && <Button label={editing ? tr('Batal') : tr('Ganti')} variant="outline" disabled={busy} onPress={() => { setEditing(!editing); setDraft(''); setResult(null); }} />}
        {!!saved && <Button label={tr('Hapus')} variant="danger" disabled={busy} onPress={remove} />}
      </Row>
      {result && tone && (
        <Row style={{ alignItems: 'flex-start', gap: 8 }}>
          <Icon size={17} color={tone} />
          <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
            <T size={13} color={tone}>{result.message}</T>
          </View>
        </Row>
      )}
      {!saved && <Press accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync('https://aistudio.google.com/apikey')} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
        <T size={13} bold color={c.primary}>{tr('Buat key di AI Studio')}</T>
      </Press>}
    </View>
  );
}
