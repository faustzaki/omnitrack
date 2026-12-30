import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Platform, ScrollView, TextInput, View } from 'react-native';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { useNetInfo } from '@react-native-community/netinfo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { History, Send, Trash2, Plus } from '../../src/modules/ui/icons';
import { Button, NAV_SPACE, Press, Reveal, Row, Sheet, T } from '../../src/modules/ui';
import { Backdrop } from '../../src/modules/ui/Backdrop';
import { AiLoader, Logo } from '../../src/modules/ui/Logo';
import { ProposalCard } from '../../src/modules/shared/ProposalCard';
import { parseReply, Reply, WRAP } from '../../src/modules/shared/Reply';
import { useSettingsStore } from '../../src/stores/settingsStore';
import { useTheme } from '../../src/constants/theme';
import { clearChatHistory, getChatHistory, getChatSessions, insertChatMessage, updateChatMessagePreview, type ChatSession } from '../../src/services/localDb';
import { askOmniAI } from '../../src/services/aiService';
import { actionPage, planActions, runPlan, type AiAction, type Step } from '../../src/services/aiActions';
import { loadFinance, useFinance } from '../../src/services/financeData';
import { buildPrompts } from '../../src/lib/prompts';
import { syncRecurringReminders, syncSavingReminders } from '../../src/services/notificationService';
import { flushToSupabase } from '../../src/services/syncQueue';
import { confirm } from '../../src/lib/confirm';
import { localDate, newId, rupiah } from '../../src/lib/format';
import { dataChanged, toast } from '../../src/lib/toast';
import { buzzError, buzzReply } from '../../src/lib/haptics';
import { useCompact, useLayout } from '../../src/lib/layout';
import type { ChatMessage } from '../../src/types';
import { tr, trName } from '../../src/lib/i18n';

type Proposal = { actions: AiAction[]; steps: Step[] };

/** Usulan perubahan yang tersimpan di pesan AI; null kalau isinya tidak dikenal. */
function parseProposal(raw?: string | null): Proposal | null {
  try {
    const p = JSON.parse(raw ?? '');
    if (Array.isArray(p.actions) && Array.isArray(p.steps)) return p;
    // Bentuk lama: satu draf transaksi.
    if (p.action !== 'record_transaction' || !(Number(p.data.amount) > 0)) return null;
    const { type, amount, category, note } = p.data;
    return {
      actions: [{ aksi: 'tambah_transaksi', jenis: type, nominal: amount, kategori: category, catatan: note }],
      steps: [{ title: tr('Tambah {0} {1}', type === 'income' ? 'pemasukan' : 'pengeluaran', rupiah(Number(amount))), detail: [trName(category), note].filter(Boolean).join(' · ') }],
    };
  } catch {
    return null;
  }
}

/** Ruang di bawah kolom chat yang mengikuti keyboard frame demi frame, di thread UI. */
function KeyboardSpacer({ rest }: { rest: number }) {
  // Aplikasi ini edge-to-edge, jadi tinggi keyboard dihitung dari tepi bawah layar.
  const keyboard = useAnimatedKeyboard({ isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true });
  const style = useAnimatedStyle(() => ({ height: Math.max(rest, keyboard.height.value + 8) }), [rest]);
  return <Animated.View style={style} />;
}

export default function AIScreen() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { desktop } = useLayout();
  const compact = useCompact();
  // Hook keyboard mengubah perilaku seluruh aplikasi, jadi hanya dipasang selagi chat terbuka.
  const focused = useIsFocused();
  const rest = desktop && !compact ? 24 : NAV_SPACE + insets.bottom - 20;
  const offline = useNetInfo().isConnected === false;
  const [messages, setMessages] = useState<ChatMessage[]>([]); // terbaru di depan
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [fresh, setFresh] = useState(''); // id jawaban yang baru datang, bagiannya muncul berurutan
  const { data } = useFinance();
  // Contoh pertanyaan berganti tiap kali layar dibuka.
  const [turn, setTurn] = useState(() => Math.floor(Math.random() * 100));
  useFocusEffect(useCallback(() => { setTurn((n) => n + 1); }, []));
  const prompts = buildPrompts(data, turn);

  // "Tanya OmniAI" dari pop up insight: pertanyaannya diisikan, dikirim kalau pengguna setuju.
  const router = useRouter();
  const { ask } = useLocalSearchParams<{ ask?: string }>();
  useEffect(() => {
    if (!ask) return;
    setInput(ask);
    router.setParams({ ask: undefined });
  }, [ask, router]);

  const session = useSettingsStore((s) => s.chatSession);
  const setSession = useSettingsStore((s) => s.setChatSession);
  const [sessions, setSessions] = useState<ChatSession[] | null>(null); // null: pop up tertutup

  useFocusEffect(useCallback(() => {
    getChatHistory(50, session).then(setMessages).catch(console.error);
  }, [session]));

  // Jawaban bisa datang setelah pindah sesi: simpan ke sesi asalnya, jangan tampilkan di sesi lain.
  const push = async (msg: Omit<ChatMessage, 'id' | 'created_at'>, sid = session, id = newId()) => {
    const full = { ...msg, id, created_at: new Date().toISOString() };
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
    confirm(tr('Hapus sesi?'), tr('"{0}" beserta isinya akan dihapus.', s.title ?? tr('Obrolan')), async () => {
      await clearChatHistory(s.id);
      if (s.id === session) setMessages([]);
      setSessions(await getChatSessions());
      toast.deleted(tr('Sesi berhasil dihapus.'));
    });

  const send = async (text: string) => {
    const value = text.trim();
    if (!value || typing || offline) return;
    setInput('');
    setTyping(true);
    try {
      // Riwayat diambil sebelum pesan ini disimpan supaya tidak terkirim dua kali.
      const history = (await getChatHistory(12, session)).reverse();
      await push({ sender: 'user', text: value });
      const { text: reply, actions } = await askOmniAI(value, history);
      const steps = actions && planActions(actions, await loadFinance()).map(({ title, detail, danger }) => ({ title, detail, danger }));
      const id = newId();
      setFresh(id);
      buzzReply(parseReply(reply).blocks.length);
      await push({ sender: 'ai', text: reply, is_preview: actions ? 1 : 0, preview_data: actions ? JSON.stringify({ actions, steps }) : null }, session, id);
    } catch (error) {
      buzzError();
      await push({ sender: 'ai', text: tr('Gagal menjawab. {0}', error instanceof Error ? error.message : tr('Tidak bisa menghubungi AI.')) });
    } finally {
      setTyping(false);
    }
  };

  const setPending = async (id: string, pending: boolean) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, is_preview: pending ? 1 : 0 } : m)));
    await updateChatMessagePreview(id, pending);
  };

  const afterChange = async () => {
    dataChanged();
    flushToSupabase();
    // Pengingat hanya ada di HP; di web panggilan ini memang gagal.
    await Promise.allSettled([syncSavingReminders(), loadFinance().then((d) => syncRecurringReminders(d.recurring))]);
  };

  /** `chosen`: aksi yang dicentang pengguna; null berarti dibatalkan. */
  const resolve = async (msg: ChatMessage, chosen: AiAction[] | null) => {
    // Tombol disembunyikan lebih dulu supaya tidak tersimpan dua kali.
    await setPending(msg.id, false);
    if (!chosen) return push({ sender: 'ai', text: tr('Tidak jadi disimpan.') });
    try {
      // Diperiksa ulang karena data bisa berubah sejak usulan dibuat.
      const plan = planActions(chosen, await loadFinance());
      const undo = await runPlan(plan);
      const total = plan.length > 1 ? tr('{0} perubahan', plan.length) : tr('Perubahan');
      const deleting = plan.every((s) => s.danger);
      const show = deleting ? toast.deleted : toast.saved;
      show(deleting ? tr('{0} data berhasil dihapus.', plan.length) : tr('{0} berhasil tersimpan.', total), async () => {
        await undo();
        await push({ sender: 'ai', text: tr('{0} tadi sudah dibatalkan.', total) });
        await afterChange();
      });
      await push({ sender: 'ai', text: tr('Tersimpan:\n{0}', plan.map((s, i) => `- ${s.title} (${tr(actionPage(chosen[i]!.aksi).name)})`).join('\n')) });
      await afterChange();
    } catch (error) {
      await setPending(msg.id, true);
      toast.error(tr('Belum tersimpan: {0}.', error instanceof Error ? error.message : tr('terjadi kesalahan')));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + (desktop ? 24 : 12) }}>
      <Backdrop theme={c} />
      <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
      <Row style={{ paddingHorizontal: 16, paddingBottom: 12, backgroundColor: c.print ? c.bg : undefined }}>
        <Logo ai size={36} />
        <View style={{ flex: 1 }} />
        <Press accessibilityLabel={tr('Ganti sesi obrolan')} hitSlop={10} onPress={openSessions}>
          <History size={21} color={c.text} />
        </Press>
        {messages.length > 0 && (
          <Press accessibilityLabel={tr('Hapus obrolan')} hitSlop={12} onPress={() => confirm(tr('Hapus obrolan?'), tr('Semua pesan di sesi ini akan dihapus.'), async () => { await clearChatHistory(session); setMessages([]); toast.deleted(tr('Obrolan berhasil dihapus.')); })}>
            <Trash2 size={20} color={c.text} />
          </Press>
        )}
      </Row>

      {messages.length === 0 && !typing ? (
        <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 10 }}>
          <Reveal style={{ gap: 10 }}>
          <Logo ai size={84} />
          <T size={28} title>{tr('Mau tanya atau catat apa?')}</T>
          <T muted style={{ marginBottom: 6 }}>{tr('OmniAI bisa membaca datamu dan mengusulkan perubahan. Tidak ada yang tersimpan sebelum kamu setuju.')}</T>
          </Reveal>
          {prompts.map((p, i) => <Reveal key={p} index={i + 1}><Button label={p} variant="outline" disabled={offline} onPress={() => send(p)} /></Reveal>)}
        </ScrollView>
      ) : (
        <FlatList
          inverted
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          ListHeaderComponent={typing ? <View style={{ alignSelf: 'flex-start', backgroundColor: c.print ? c.bg : undefined }}><AiLoader /></View> : null}
          renderItem={({ item, index }) => {
            const mine = item.sender === 'user';
            const proposal = item.is_preview ? parseProposal(item.preview_data) : null;
            const reply = mine ? null : parseReply(item.text);
            const bubble = (
              <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', minWidth: 0, overflow: 'hidden', borderRadius: Math.min(c.radius, 18), padding: 12, gap: 8, backgroundColor: mine ? c.primary : c.card, borderWidth: mine && !c.shadow ? 0 : c.borderWidth, borderColor: c.border }}>
                {reply ? <Reply blocks={reply.blocks} fresh={item.id === fresh} /> : <T color={c.onPrimary} style={WRAP}>{item.text}</T>}
                {proposal && <ProposalCard actions={proposal.actions} steps={proposal.steps} onSave={(chosen) => resolve(item, chosen)} onCancel={() => resolve(item, null)} />}
              </View>
            );
            // Pertanyaan lanjutan hanya di jawaban terakhir, supaya obrolan lama tetap rapi.
            if (!reply?.asks.length || index > 0 || typing || proposal) return bubble;
            return (
              <View style={{ gap: 8 }}>
                {bubble}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {reply.asks.map((q) => (
                    <Press key={q} disabled={offline} onPress={() => send(q)} style={{ maxWidth: '100%', paddingVertical: 9, paddingHorizontal: 14, borderRadius: c.control, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, opacity: offline ? 0.5 : 1 }}>
                      <T size={13} style={WRAP}>{q}</T>
                    </Press>
                  ))}
                </View>
              </View>
            );
          }}
        />
      )}

      <Row style={{ paddingHorizontal: 12, paddingTop: 8 }}>
        <TextInput
          value={input}
          onChangeText={setInput}
          editable={!offline}
          maxLength={500}
          placeholder={offline ? tr('Offline: AI butuh internet') : tr('Ketik pesan…')}
          placeholderTextColor={c.muted}
          onSubmitEditing={() => send(input)}
          returnKeyType="send"
          style={{ flex: 1, minHeight: 46, borderRadius: c.control, paddingHorizontal: 16, borderWidth: c.borderWidth, borderColor: c.border, backgroundColor: c.card, color: c.text, fontFamily: c.font.body, outlineColor: c.primary }}
        />
        <Press accessibilityLabel={tr('Kirim')} disabled={!input.trim() || typing || offline} onPress={() => send(input)} style={{ width: 46, height: 46, borderRadius: c.control, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, opacity: !input.trim() || offline ? 0.5 : 1 }}>
          <Send size={20} color={c.onPrimary} />
        </Press>
      </Row>
      {focused && Platform.OS !== 'web' ? <KeyboardSpacer rest={rest} /> : <View style={{ height: rest }} />}
      </View>

      <Sheet visible={!!sessions} title={tr('Sesi obrolan')} onClose={() => setSessions(null)}>
        <Button label={tr('Obrolan baru')} icon={<Plus size={18} color={c.onPrimary} />} onPress={() => pick(newId())} />
        {sessions?.map((s) => (
          <Row key={s.id} style={{ padding: 12, borderRadius: Math.min(c.radius, 16), borderWidth: 1, borderColor: s.id === session ? c.primary : c.border }}>
            <Press accessibilityLabel={tr('Buka sesi {0}', s.title ?? tr('Obrolan'))} onPress={() => pick(s.id)} style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <T bold={s.id === session} numberOfLines={1}>{s.title ?? tr('Obrolan')}</T>
              <T muted size={12}>{localDate(new Date(s.last))} · {tr('{0} pesan', s.total)}</T>
            </Press>
            <Press accessibilityLabel={tr('Hapus sesi')} hitSlop={10} onPress={() => removeSession(s)}>
              <Trash2 size={18} color={c.muted} />
            </Press>
          </Row>
        ))}
      </Sheet>
    </View>
  );
}
