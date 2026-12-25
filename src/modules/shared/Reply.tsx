import React from 'react';
import { Platform, View } from 'react-native';
import { useTheme } from '../../constants/theme';
import { REPLY_STEP_MS } from '../../lib/haptics';
import { Progress, T } from '../ui';
import { AiMark } from '../ui/Logo';
import { Reveal } from '../ui/motion';

// Di web, kata atau tautan panjang tidak patah sendiri dan bisa keluar dari bubble.
export const WRAP = (Platform.OS === 'web' ? { wordBreak: 'break-word', overflowWrap: 'anywhere' } : {}) as object;

type Block =
  | { kind: 'text' | 'heading' | 'quote' | 'code'; text: string }
  | { kind: 'item'; text: string; marker: string }
  | { kind: 'bar'; text: string; value: string; ratio: number }
  | { kind: 'gap' };

/** Memecah jawaban AI jadi blok tampilan dan pertanyaan lanjutan. Yang tidak dikenal tetap tampil sebagai teks. */
export function parseReply(raw: string): { blocks: Block[]; asks: string[] } {
  const blocks: Block[] = [];
  const asks: string[] = [];
  let code = false;
  // Spasi keras: "Rp" tidak boleh terpisah baris dari angkanya.
  for (const line of raw.replace(/Rp (?=\d)/g, 'Rp\u00a0').split('\n')) {
    const text = line.trim();
    if (text.startsWith('```')) {
      code = !code;
      continue;
    }
    if (code) {
      blocks.push({ kind: 'code', text: line });
      continue;
    }
    // Model kadang menaruh penanda di dalam daftar, jadi tanda "-" di depannya diabaikan.
    const ask = text.match(/^(?:[-*•]\s+)?\[tanya\]\s*(.+)$/i);
    const bar = text.match(/^(?:[-*•]\s+)?\[bar\s+(\d+(?:[.,]\d+)?)\s*%?\]\s*(.+)$/i);
    const item = text.match(/^([-*•]|\d+[.)])\s+(.*)$/);
    if (ask) asks.push(ask[1]!.replace(/\*\*/g, ''));
    else if (bar) {
      const [name, ...value] = bar[2]!.replace(/\*\*/g, '').split('|');
      blocks.push({ kind: 'bar', text: name!.trim(), value: value.join('|').trim(), ratio: Math.min(1, Number(bar[1]!.replace(',', '.')) / 100) });
    } else if (!text) {
      if (blocks.length && blocks[blocks.length - 1]!.kind !== 'gap') blocks.push({ kind: 'gap' });
    } else if (/^#{1,6}\s+/.test(text)) blocks.push({ kind: 'heading', text: text.replace(/^#{1,6}\s+/, '') });
    else if (/^>\s*\S/.test(text)) blocks.push({ kind: 'quote', text: text.replace(/^>\s*/, '') });
    else if (item) blocks.push({ kind: 'item', text: item[2]!, marker: /\d/.test(item[1]!) ? item[1]! : '•' });
    else blocks.push({ kind: 'text', text });
  }
  while (blocks[blocks.length - 1]?.kind === 'gap') blocks.pop();
  return { blocks, asks: asks.slice(0, 3) };
}

/** Isi jawaban AI: judul, **tebal**, daftar, sorotan, dan batang perbandingan. `fresh`: bagiannya muncul berurutan. */
export function Reply({ blocks, fresh }: { blocks: Block[]; fresh?: boolean }) {
  const c = useTheme();
  const rich = (text: string, bold?: boolean) => (
    <T bold={bold} size={bold ? 16 : 14} style={[{ flexShrink: 1, minWidth: 0, lineHeight: bold ? 23 : 21 }, WRAP]}>
      {text.replace(/`/g, '').split('**').map((part, n) => (n % 2 ? <T key={n} bold size={bold ? 16 : 14}>{part}</T> : part))}
    </T>
  );
  const draw = (b: Block) => {
    switch (b.kind) {
      case 'gap':
        return <View style={{ height: 4 }} />;
      case 'heading':
        return rich(b.text, true);
      case 'code':
        return <T style={[{ lineHeight: 21, fontFamily: undefined }, WRAP]}>{b.text}</T>;
      case 'item':
        return <View style={{ flexDirection: 'row', gap: 8 }}><T style={{ lineHeight: 21 }}>{b.marker}</T>{rich(b.text)}</View>;
      case 'quote':
        return (
          <View style={{ flexDirection: 'row', gap: 8, marginVertical: 2, paddingVertical: 8, paddingHorizontal: 10, borderRadius: Math.min(c.radius, 12), backgroundColor: `${c.primary}1F` }}>
            <AiMark size={17} />
            {rich(b.text)}
          </View>
        );
      case 'bar':
        return (
          <View style={{ gap: 5, paddingVertical: 3, minWidth: 220 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <T size={13} style={[{ flexShrink: 1 }, WRAP]}>{b.text}</T>
              <T bold size={13} style={{ flexShrink: 0, maxWidth: '60%' }}>{b.value}</T>
            </View>
            <Progress ratio={b.ratio} />
          </View>
        );
      default:
        return rich(b.text);
    }
  };
  return (
    <View style={{ gap: 4 }}>
      {blocks.map((b, i) => (fresh ? <Reveal key={i} delay={Math.min(i, 10) * REPLY_STEP_MS}>{draw(b)}</Reveal> : <View key={i}>{draw(b)}</View>))}
    </View>
  );
}
