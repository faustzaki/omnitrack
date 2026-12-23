import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Bell, CalendarClock, ChevronRight, PiggyBank, Target, TrendingUp } from '../ui/icons';
import { useTheme } from '../../constants/theme';
import { buildNotifs, type Notif } from '../../lib/notifs';
import { useFinance } from '../../services/financeData';
import { useSettingsStore } from '../../stores/settingsStore';
import { Empty, Press, Sheet, T } from '../ui';
import { tr } from '../../lib/i18n';

const ICONS = { bill: CalendarClock, budget: Target, daily: TrendingUp, saving: PiggyBank };

/** Lonceng dengan jumlah yang belum dibaca; daftar muncul sebagai pop up. */
export function NotifBell() {
  const c = useTheme();
  const router = useRouter();
  const { data } = useFinance();
  const { dailyTarget, readNotifs, markRead } = useSettingsStore();
  const [open, setOpen] = useState(false);
  const list = data ? buildNotifs(data, dailyTarget) : [];
  const unread = list.filter((n) => !readNotifs.includes(n.id));
  const color = { danger: c.red, warn: c.amber, info: c.primary };

  const show = (n: Notif) => {
    markRead([n.id]);
    setOpen(false);
    router.navigate({ pathname: n.path, params: n.focus ? { focus: n.focus } : {} } as never);
  };

  return (
    <>
      <Press accessibilityLabel={unread.length ? tr('Notifikasi, {0} belum dibaca', unread.length) : tr('Notifikasi')} hitSlop={10} onPress={() => setOpen(true)} style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}>
        <Bell size={22} color={c.text} />
        {unread.length > 0 && (
          <View style={{ position: 'absolute', top: 0, right: -2, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: c.red }}>
            <T size={10} bold color={c.card}>{unread.length}</T>
          </View>
        )}
      </Press>

      <Sheet visible={open} title={tr('Notifikasi')} onClose={() => setOpen(false)}>
        {list.length === 0 && <Empty text={tr('Belum ada pengingat.')} />}
        {list.map((n) => {
          const Icon = ICONS[n.kind];
          const fresh = !readNotifs.includes(n.id);
          return (
            <Press key={n.id} accessibilityLabel={n.title} onPress={() => show(n)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: Math.min(c.radius, 16), backgroundColor: fresh ? c.field : 'transparent', borderWidth: 1, borderColor: fresh ? color[n.level] : c.border }}>
              <Icon size={20} color={color[n.level]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T bold={fresh} size={13}>{n.title}</T>
                <T muted size={12}>{n.body}</T>
              </View>
              {fresh && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color[n.level] }} />}
              <ChevronRight size={16} color={c.muted} />
            </Press>
          );
        })}
        {unread.length > 0 && (
          <Press accessibilityLabel={tr('Tandai semua dibaca')} onPress={() => markRead(unread.map((n) => n.id))} style={{ alignItems: 'center', paddingVertical: 8 }}>
            <T bold size={13} color={c.primary}>{tr('Tandai semua dibaca')}</T>
          </Press>
        )}
      </Sheet>
    </>
  );
}
