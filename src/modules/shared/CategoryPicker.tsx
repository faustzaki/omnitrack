import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTheme } from '../../constants/theme';
import { OTHER } from '../../lib/categories';
import { tr, trName } from '../../lib/i18n';
import { Chips, Input, Press, T, toOptions } from '../ui';
import { ChevronRight } from '../ui/icons';

/** Di atas ini pilihan jadi daftar turun supaya form tidak penuh. */
const MAX_CHIPS = 9;

/** Pilihan kategori. Memilih "Lainnya" membuka kolom untuk membuat kategori baru. */
export function CategoryPicker({ options, value, onChange, custom, onCustom }: {
  options: string[]; value: string; onChange: (category: string) => void; custom?: string; onCustom?: (name: string) => void;
}) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const pick = (next: string) => { setOpen(false); onChange(next); };

  return (
    <View style={{ gap: 8 }}>
      {options.length <= MAX_CHIPS ? (
        <Chips options={toOptions(options)} value={value} onChange={pick} />
      ) : (
        <View style={{ borderWidth: c.borderWidth, borderColor: c.border, borderRadius: Math.min(c.radius, 16), backgroundColor: c.field, overflow: 'hidden' }}>
          <Press accessibilityLabel={tr('Pilih kategori')} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}>
            <T size={15} style={{ flex: 1 }}>{trName(value)}</T>
            <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
              <ChevronRight size={18} color={c.muted} />
            </View>
          </Press>
          {open && (
            <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 220, borderTopWidth: 1, borderColor: c.border }}>
              {options.map((o) => (
                <Press key={o} accessibilityState={{ selected: o === value }} onPress={() => pick(o)} style={{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 14 }}>
                  <T bold={o === value} color={o === value ? c.primary : c.text}>{trName(o)}</T>
                </Press>
              ))}
            </ScrollView>
          )}
        </View>
      )}
      {value === OTHER && onCustom && (
        <Input label={tr('Kategori baru (opsional)')} placeholder={tr('Cicilan, Asuransi, Arisan, …')} value={custom} onChangeText={onCustom} maxLength={30} />
      )}
    </View>
  );
}
