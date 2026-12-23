import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useNetInfo } from '@react-native-community/netinfo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Send, Trash2 } from 'lucide-react-native';
import { Button, NAV_SPACE, Row, T } from '../../src/modules/ui';
import { useTheme } from '../../src/constants/theme';
import { clearChatHistory, getChatHistory, insertChatMessage, insertTransaction, updateChatMessagePreview } from '../../src/services/localDb';
import { sendMessageToGemini } from '../../src/services/aiService';
import { flushToSupabase } from '../../src/services/syncQueue';
import { confirm } from '../../src/lib/confirm';
import { localDate, newId, rupiah } from '../../src/lib/format';
import { toast } from '../../src/lib/toast';
import { useLayout } from '../../src/lib/layout';
import type { ChatMessage } from '../../src/types';

const PROMPTS = ['Analisa pengeluaranku bulan ini', 'Buatkan rencana budget', 'Tips berhemat'];

/** Draf transaksi dari AI; null kalau bukan draf yang valid. */
function parseDraft(raw?: string | null) {
  try {
    const p = JSON.parse(raw ?? '');
    const amount = Number(p.data.amount);
    if (p.action !== 'record_transaction' || !(amount > 0)) return null;
    return {
      type: p.data.type === 'income' ? ('income' as const) : ('expense' as const),
      amount,
      category: String(p.data.category || 'Lainnya'),
      note: String(p.data.note || ''),
    };
  } catch {
    return null;
  }
}

export default function AIScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { desktop } = useLayout();
  const offline = useNetInfo().isConnected === false;
  const [messages, setMessages] = useState<ChatMessage[]>([]); // terbaru di depan
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);

  useFocusEffect(useCallback(() => {
    getChatHistory(50).then(setMessages).catch(console.error);
  }, []));

  const push = async (msg: Omit<ChatMessage, 'id' | 'created_at'>) => {
    const full = { ...msg, id: newId(), created_at: new Date().toISOString() };
    setMessages((prev) => [full, ...prev]);
    await insertChatMessage(full);
  };

  const send = async (text: string) => {
    const value = text.trim();
    if (!value || typing || offline) return;
    setInput('');
    setTyping(true);
    try {
      // Minta jawaban dulu: riwayat yang dikirim ke AI belum berisi pesan ini.
      const request = sendMessageToGemini({ text: value });
      await push({ sender: 'user', text: value });
      const reply = await request;
      const block = reply.match(/```json\s*([\s\S]*?)\s*```/);
      const draft = block && parseDraft(block[1]) ? block[1]! : null;
      const clean = reply.replace(/```json[\s\S]*?```/g, '').trim() || 'Cek draf transaksi berikut:';
      await push({ sender: 'ai', text: clean, is_preview: draft ? 1 : 0, preview_data: draft });
    } catch (error) {
      await push({ sender: 'ai', text: `Error: ${error instanceof Error ? error.message : 'gagal menghubungi AI'}` });
    } finally {
      setTyping(false);
    }
  };

  const resolve = async (msg: ChatMessage, accept: boolean) => {
    // Sembunyikan tombol lebih dulu supaya tidak tersimpan dua kali.
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, is_preview: 0 } : m)));
    try {
      await updateChatMessagePreview(msg.id, false);
      const draft = parseDraft(msg.preview_data);
      if (accept && draft) {
        await insertTransaction({ id: newId(), user_id: 'default-user', date: localDate(), ...draft });
        flushToSupabase();
      }
      await push({ sender: 'ai', text: accept ? 'Transaksi tersimpan.' : 'Pencatatan dibatalkan.' });
    } catch {
      toast.error('Gagal memproses draf.');
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + (desktop ? 24 : 12) }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
      <Row style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
        <T size={24} bold style={{ flex: 1 }}>OmniAI</T>
        {messages.length > 0 && (
          <Pressable accessibilityLabel="Hapus obrolan" hitSlop={12} onPress={() => confirm('Hapus obrolan?', 'Seluruh riwayat chat akan dihapus.', async () => { await clearChatHistory(); setMessages([]); })}>
            <Trash2 size={20} color={c.muted} />
          </Pressable>
        )}
      </Row>

      {messages.length === 0 && !typing ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 10 }}>
          <T muted style={{ textAlign: 'center' }}>Tanya soal keuanganmu, atau minta catat transaksi.</T>
          {PROMPTS.map((p) => <Button key={p} label={p} variant="outline" disabled={offline} onPress={() => send(p)} />)}
        </View>
      ) : (
        <FlatList
          inverted
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          ListHeaderComponent={typing ? <ActivityIndicator color={c.primary} /> : null}
          renderItem={({ item }) => {
            const mine = item.sender === 'user';
            const draft = item.is_preview ? parseDraft(item.preview_data) : null;
            return (
              <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', borderRadius: 16, padding: 12, gap: 8, backgroundColor: mine ? c.primary : c.card, borderWidth: mine ? 0 : 1, borderColor: c.border }}>
                <T color={mine ? c.onPrimary : c.text}>{item.text}</T>
                {draft && (
                  <>
                    <T bold>{draft.type === 'income' ? 'Pemasukan' : 'Pengeluaran'} {rupiah(draft.amount)}</T>
                    <T muted size={12}>{draft.category}{draft.note ? ` · ${draft.note}` : ''}</T>
                    <Row>
                      <Button label="Batal" variant="outline" onPress={() => resolve(item, false)} />
                      <Button label="Simpan" onPress={() => resolve(item, true)} />
                    </Row>
                  </>
                )}
              </View>
            );
          }}
        />
      )}

      <Row style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: desktop ? 24 : NAV_SPACE + insets.bottom - 20 }}>
        <TextInput
          value={input}
          onChangeText={setInput}
          editable={!offline}
          maxLength={500}
          placeholder={offline ? 'Offline: AI butuh internet' : 'Ketik pesan…'}
          placeholderTextColor={c.muted}
          onSubmitEditing={() => send(input)}
          returnKeyType="send"
          style={{ flex: 1, minHeight: 46, borderRadius: 23, paddingHorizontal: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, color: c.text }}
        />
        <Pressable accessibilityLabel="Kirim" disabled={!input.trim() || typing || offline} onPress={() => send(input)} style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, opacity: !input.trim() || offline ? 0.5 : 1 }}>
          <Send size={20} color={c.onPrimary} />
        </Pressable>
      </Row>
      </View>
    </KeyboardAvoidingView>
  );
}
