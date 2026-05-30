import React, { useState, useCallback } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Text, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, useFocusEffect } from 'expo-router';
import { GrabLogForm } from '../../src/modules/grab/GrabLogForm';
import { SegmentedControl } from '../../src/modules/shared/SegmentedControl';
import { useThemeColors } from '../../src/constants/theme';
import { ScreenGradient } from '../../src/modules/shared/ScreenGradient';
import { getGrabLogsByUser } from '../../src/services/localDb';
import { GrabLog } from '../../src/types';
import { Bike } from 'lucide-react-native';

export default function GrabLogScreen() {
  const colors = useThemeColors();
  const isDark = true;
  const styles = getStyles(colors);
  const insets = useSafeAreaInsets();
  
  const [timeFilter, setTimeFilter] = useState('1 Minggu');
  const [grabLogs, setGrabLogs] = useState<GrabLog[]>([]);

  const fetchGrabLogs = useCallback(async () => {
    try {
      const data = await getGrabLogsByUser('default-user');
      setGrabLogs(data);
    } catch (error) {
      console.error('Failed to fetch grab logs:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchGrabLogs();
    }, [fetchGrabLogs])
  );

  const filteredLogs = grabLogs.filter(log => {
    const logDate = new Date(log.date);
    const now = new Date();
    
    if (timeFilter === '1 Minggu') {
      const limit = new Date();
      limit.setDate(now.getDate() - 7);
      return logDate >= limit;
    } else {
      const limit = new Date();
      limit.setDate(now.getDate() - 30);
      return logDate >= limit;
    }
  });

  return (
    <ScreenGradient style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      
      {/* Custom Header with Safe Area */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) + 16 }]}>
        <Text style={styles.headerTitle}>Log Grab</Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scroll}>
          <GrabLogForm onSuccess={fetchGrabLogs} />
          
          <View style={styles.historySection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Riwayat Log Grab</Text>
              <View style={{ width: 160 }}>
                <SegmentedControl
                  options={['1 Minggu', '1 Bulan']}
                  selectedValue={timeFilter}
                  onValueChange={setTimeFilter}
                />
              </View>
            </View>

            {filteredLogs.length === 0 ? (
              <Text style={styles.emptyText}>Tidak ada log dalam periode ini</Text>
            ) : (
              filteredLogs.map((log) => {
                const color = colors.GRAY;
                
                return (
                  <View 
                    key={log.id} 
                    style={[
                      styles.itemCard,
                      { 
                        backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF',
                        borderColor: isDark ? '#2C2C2E' : '#E5E5EA',
                      }
                    ]}
                  >
                    <View style={styles.itemRow}>
                      <View style={[styles.iconContainer, { backgroundColor: `${color}20` }]}>
                        <Bike color={color} size={18} />
                      </View>
                      <View style={styles.itemDetails}>
                        <Text style={styles.itemTitle}>Grab Session</Text>
                        {log.note ? <Text style={styles.itemNote}>{log.note}</Text> : null}
                        <Text style={styles.itemDate}>{log.date}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[styles.itemAmount, { color: colors.GREEN }]}>
                          +Rp {log.total_profit.toLocaleString('id-ID')}
                        </Text>
                        <Text style={styles.subAmount}>Net: Rp {log.net_income.toLocaleString('id-ID')}</Text>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenGradient>
  );
}

const getStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.TEXT_PRIMARY,
  },
  scroll: { padding: 16, paddingBottom: 120 },
  historySection: { marginTop: 24 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.TEXT_PRIMARY,
  },
  emptyText: {
    color: colors.TEXT_TERTIARY,
    textAlign: 'center',
    marginTop: 20,
    fontSize: 14,
  },
  itemCard: {
    marginBottom: 10,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  itemDetails: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.TEXT_PRIMARY,
  },
  itemNote: {
    fontSize: 12,
    color: colors.TEXT_TERTIARY,
    marginTop: 2,
  },
  itemDate: {
    fontSize: 11,
    color: colors.TEXT_TERTIARY,
    marginTop: 2,
  },
  itemAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
  subAmount: {
    fontSize: 10,
    color: colors.TEXT_TERTIARY,
    marginTop: 2,
  },
});
