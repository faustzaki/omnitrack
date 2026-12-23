import React, { useCallback, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useNetInfo } from '@react-native-community/netinfo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MessagesSquare, Send, Trash2, PlusBare } from '../../src/modules/ui/icons';
import { Button, Loop, NAV_SPACE, Press, Reveal, Row, Sheet, T } from '../../src/modules/ui';
import { Backdrop } from '../../src/modules/ui/Backdrop';
import { AiLoader, Logo } from '../../src/modules/ui/Logo';
import { useSettingsStore } from '../../src/stores/settingsStore';
import { useTheme } from '../../src/constants/theme';
import { clearChatHistory, getChatHistory, getChatSessions, insertChatMessage, deleteTransaction, insertTransaction, updateChatMessagePreview, type ChatSession } from '../../src/services/localDb';
import { sendMessageToGemini } from '../../src/services/aiService';
import { flushToSupabase } from '../../src/services/syncQueue';
import { confirm } from '../../src/lib/confirm';
import { localDate, newId, rupiah } from '../../src/lib/format';
import { toast } from '../../src/lib/toast';
import { useCompact, useLayout } from '../../src/lib/layout';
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

// Di web, kata atau tautan panjang tidak patah sendiri dan bisa keluar dari bubble.
const WRAP = (Platform.OS === 'web' ? { wordBreak: 'break-word', overflowWrap: 'anywhere' } : {}) as object;

/** Format ringan jawaban AI: judul, **tebal**, daftar, dan blok kode. */
function Reply({ text, color }: { text: string; color: string }) {
  const c = useTheme();
  let code = false;
  return (
    <View style={{ gap: 4 }}>
      {text.split('\n').map((line, i) => {
        if (line.trim().startsWith('```')) {
          code = !code;
          return null;
        }
        if (!line.trim()) return <View key={i} style={{ height: 4 }} />;
        const heading = !code && /^\s*#{1,6}\s+/.test(line);
        const marker = code || heading ? null : line.match(/^\s*([-*•]|\d+[.)])\s+/);
        const body = heading ? line.replace(/^\s*#{1,6}\s+/, '') : marker ? line.slice(marker[0].length) : line;
        const parts = code ? [body] : body.replace(/`/g, '').split('**');
        return (
          <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
            {marker && <T color={color}>{/\d/.test(marker[1]!) ? marker[1] : '•'}</T>}
            <T bold={heading} color={color} style={[{ flexShrink: 1, minWidth: 0, lineHeight: 21, fontFamily: heading ? c.font.semibold : code ? undefined : c.font.reading ?? c.font.body }, WRAP]}>
              {parts.map((part, n) => (n % 2 ? <T key={n} bold color={color}>{part}</T> : part))}
            </T>
          </View>
        );
      })}
    </View>
  );
}

export default function AIScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { desktop } = useLayout();
  const compact = useCompact();
  const offline = useNetInfo().isConnected === false;
  const [messages, setMessages] = useState<ChatMessage[]>([]); // terbaru di depan
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);

  const session = useSettingsStore((s) => s.chatSession);
  const setSession = useSettingsStore((s) => s.setChatSession);
  const [sessions, setSessions] = useState<ChatSession[] | null>(null); // null: pop up tertutup

  useFocusEffect(useCallback(() => {
    getChatHistory(50, session).then(setMessages).catch(console.error);
  }, [session]));

  // Jawaban bisa datang setelah pindah sesi: simpan ke sesi asalnya, jangan tampilkan di sesi lain.
  const push = async (msg: Omit<ChatMessage, 'id' | 'created_at'>, sid = session) => {
    const full = { ...msg, id: newId(), created_at: new Date().toISOString() };
    if (useSettingsStore.getState().chatSession === sid) setMessages((prev) => [full, ...prev]);
    await insertChatMessage({ ...full, session_id: sid });
  };

  const openSessions = async () => setSessions(await getChatSessions());
  const pick = (id: string) => {
    setSessions(null);
    if (id !== session) setMessages([]);
    setSession(id);
  };
  const removeSession = (s: ChatSession) =>
    confirm('Hapus sesi?', `"${s.title ?? 'Obrolan'}" beserta isinya akan dihapus.`, async () => {
      await clearChatHistory(s.id);
      if (s.id === session) setMessages([]);
      setSessions(await getChatSessions());
    });

  const send = async (text: string) => {
    const value = text.trim();
    if (!value || typing || offline) return;
    setInput('');
    setTyping(true);
    try {
      // Minta jawaban dulu: riwayat yang dikirim ke AI belum berisi pesan ini.
      const request = sendMessageToGemini({ text: value, sessionId: session });
      await push({ sender: 'user', text: value });
      const reply = await request;
      const block = reply.match(/```json\s*([\s\S]*?)\s*```/);
      const draft = block && parseDraft(block[1]) ? block[1]! : null;
      const clean = reply.replace(/```json[\s\S]*?```/g, '').trim() || 'Cek draf transaksi berikut:';
      await push({ sender: 'ai', text: clean, is_preview: draft ? 1 : 0, preview_data: draft });
    } catch (error) {
      await push({ sender: 'ai', text: `Gagal menjawab. ${error instanceof Error ? error.message : 'Tidak bisa menghubungi AI.'}` });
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
        const id = newId();
        await insertTransaction({ id, user_id: 'default-user', date: localDate(), ...draft });
        flushToSupabase();
        toast.saved('Transaksi berhasil tersimpan.', () => deleteTransaction(id));
      }
      await push({ sender: 'ai', text: accept ? 'Transaksi tersimpan.' : 'Pencatatan dibatalkan.' });
    } catch {
      toast.error('Gagal memproses draf.');
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + (desktop ? 24 : 12) }}>
      <Backdrop theme={c} />
      <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
      <Row style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
        <Logo ai size={32} color={c.primary} />
        <T size={28} display style={{ flex: 1 }}>OmniAI</T>
        <Press accessibilityLabel="Ganti sesi obrolan" hitSlop={10} onPress={openSessions}>
          <MessagesSquare size={21} color={c.text} />
        </Press>
        {messages.length > 0 && (
          <Press accessibilityLabel="Hapus obrolan" hitSlop={12} onPress={() => confirm('Hapus obrolan?', 'Semua pesan di sesi ini akan dihapus.', async () => { await clearChatHistory(session); setMessages([]); })}>
            <Trash2 size={20} color={c.muted} />
          </Press>
        )}
      </Row>

      {messages.length === 0 && !typing ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 10 }}>
          <Loop kind="float" style={{ alignSelf: 'center' }}>
            <Logo ai size={88} color={c.primary} />
          </Loop>
          <T muted style={{ textAlign: 'center' }}>Tanya soal keuanganmu, atau minta catat transaksi.</T>
          {PROMPTS.map((p, i) => <Reveal key={p} index={i + 1}><Button label={p} variant="outline" disabled={offline} onPress={() => send(p)} /></Reveal>)}
        </View>
      ) : (
        <FlatList
          inverted
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          ListHeaderComponent={typing ? <AiLoader /> : null}
          renderItem={({ item }) => {
            const mine = item.sender === 'user';
            const draft = item.is_preview ? parseDraft(item.preview_data) : null;
            return (
              <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', minWidth: 0, overflow: 'hidden', borderRadius: Math.min(c.radius, 18), padding: 12, gap: 8, backgroundColor: mine ? c.primary : c.card, borderWidth: mine && !c.shadow ? 0 : c.borderWidth, borderColor: c.border }}>
                {mine ? <T color={c.onPrimary} style={WRAP}>{item.text}</T> : <Reply text={item.text} color={c.text} />}
                {draft && (
                  <>
                    <T bold>{draft.type === 'income' ? 'Pemasukan' : 'Pengeluaran'} {rupiah(draft.amount)}</T>
                    <T muted size={12}>{draft.category}{draft.note ? ` · ${draft.note}` : ''}</T>
                    <Row style={{ flexWrap: 'wrap' }}>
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

      <Row style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: desktop && !compact ? 24 : NAV_SPACE + insets.bottom - 20 }}>
        <TextInput
          value={input}
          onChangeText={setInput}
          editable={!offline}
          maxLength={500}
          placeholder={offline ? 'Offline: AI butuh internet' : 'Ketik pesan…'}
          placeholderTextColor={c.muted}
          onSubmitEditing={() => send(input)}
          returnKeyType="send"
          style={{ flex: 1, minHeight: 46, borderRadius: c.control, paddingHorizontal: 16, borderWidth: c.borderWidth, borderColor: c.border, backgroundColor: c.card, color: c.text, fontFamily: c.font.body, outlineColor: c.primary }}
        />
        <Press accessibilityLabel="Kirim" disabled={!input.trim() || typing || offline} onPress={() => send(input)} style={{ width: 46, height: 46, borderRadius: c.control, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, opacity: !input.trim() || offline ? 0.5 : 1 }}>
          <Send size={20} color={c.onPrimary} />
        </Press>
      </Row>
      </View>

      <Sheet visible={!!sessions} title="Sesi obrolan" onClose={() => setSessions(null)}>
        <Button label="Obrolan baru" icon={<PlusBare size={18} color={c.onPrimary} />} onPress={() => pick(newId())} />
        {sessions?.map((s) => (
          <Row key={s.id} style={{ padding: 12, borderRadius: Math.min(c.radius, 16), borderWidth: 1, borderColor: s.id === session ? c.primary : c.border }}>
            <Press accessibilityLabel={`Buka sesi ${s.title ?? 'Obrolan'}`} onPress={() => pick(s.id)} style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <T bold={s.id === session} numberOfLines={1}>{s.title ?? 'Obrolan'}</T>
              <T muted size={12}>{localDate(new Date(s.last))} · {s.total} pesan</T>
            </Press>
            <Press accessibilityLabel="Hapus sesi" hitSlop={10} onPress={() => removeSession(s)}>
              <Trash2 size={18} color={c.muted} />
            </Press>
          </Row>
        ))}
      </Sheet>
    </KeyboardAvoidingView>
  );
}
