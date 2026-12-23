// src/modules/grab/WeeklyChart.tsx
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Modal, LayoutAnimation, Platform, UIManager, TextInput } from 'react-native';
import { CartesianChart, Line as VictoryLine, Area, useChartPressState } from 'victory-native';
import { LinearGradient, vec, Circle, Line as SkiaLine } from '@shopify/react-native-skia';
import { ChevronDown, ChevronUp, History, TrendingUp, TrendingDown, Minus } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedReaction, runOnJS, useAnimatedProps, useDerivedValue, LinearTransition } from 'react-native-reanimated';
import { AnimatePresence, MotiView } from 'moti';
import { MotiPressable } from 'moti/interactions';
import { GrabLog } from '../../types';

if (Platform.OS === 'android') {
  if (UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
}

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

/** Teks bergantian dipisah supaya timer-nya tidak merender ulang grafik. */
const TrendCarousel = ({ messages, isTrendUp }: { messages: string[], isTrendUp: boolean }) => {
  const [tick, setTick] = useState(0);
  const index = tick % messages.length;

  React.useEffect(() => {
    const interval = setInterval(() => setTick((prev) => prev + 1), 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <AnimatePresence exitBeforeEnter>
      <MotiView
        key={index}
        from={{ opacity: 0, translateY: 10 }}
        animate={{ opacity: 1, translateY: 0 }}
        exit={{ opacity: 0, translateY: -10 }}
        transition={{ type: 'timing', duration: 300 }}
      >
        <Text
          className={`text-sm font-semibold ${
            index === 0
              ? (isTrendUp ? 'text-accent-green' : 'text-red-500')
              : 'text-primary'
          }`}
        >
          {messages[index]}
        </Text>
      </MotiView>
    </AnimatePresence>
  );
};

export const WeeklyChart = React.memo(({ logs }: { logs: GrabLog[] }) => {
  const [range, setRange] = useState(7);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isHistoryModalVisible, setIsHistoryModalVisible] = useState(false);

  const { state, isActive } = useChartPressState({ x: "", y: { profit: 0 } });

  const triggerHaptic = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  useAnimatedReaction(
    () => state.x.value.value,
    (next, prev) => {
      if (next !== prev && next !== null && next !== undefined) {
        runOnJS(triggerHaptic)();
      }
    }
  );

  const cursorP1 = useDerivedValue(() => vec(state.x.position.value, 0));
  const cursorP2 = useDerivedValue(() => vec(state.x.position.value, 500));

  const options = [
    { label: '1 Minggu', value: 7 },
    { label: '2 Minggu', value: 14 },
    { label: '1 Bulan', value: 30 },
  ];

  const today = new Date();
  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const { chartData, filteredLogs } = React.useMemo(() => {
    const data: { day: string, profit: number, rawDate: string }[] = [];
    const logsOut: GrabLog[] = [];
    const logsByDate = new Map<string, GrabLog[]>();
    logs.forEach((l) => {
      const list = logsByDate.get(l.date);
      if (list) list.push(l);
      else logsByDate.set(l.date, [l]);
    });
    for (let i = range - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().substring(0, 10);
      
      const logsForDay = logsByDate.get(dateStr) ?? [];
      const dayProfit = logsForDay.reduce((sum, l) => sum + l.total_profit, 0);
      
      if (logsForDay.length > 0) {
        logsOut.push(...logsForDay);
      }
      
      const fullDayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
      
      let tooltipLabel = '';
      if (range === 7) {
        tooltipLabel = fullDayNames[d.getDay()] || '';
      } else if (range === 14) {
        tooltipLabel = `${dayNames[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`;
      } else {
        const pad = (n: number) => n < 10 ? '0' + n : String(n);
        tooltipLabel = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
      }
      
      data.push({ day: `${i}|${tooltipLabel}`, profit: dayProfit, rawDate: dateStr });
    }
    return { chartData: data, filteredLogs: logsOut };
  }, [range, logs]);

  const isDataEmpty = chartData.every(val => val.profit === 0);
  const currentLabel = options.find(opt => opt.value === range)?.label || '1 Minggu';

  const currentPeriodTotal = filteredLogs.reduce((sum, l) => sum + l.total_profit, 0);
  const activeDaysCount = chartData.filter(d => d.profit > 0).length || 1;
  const averageDaily = Math.round(currentPeriodTotal / activeDaysCount);
  
  let bestDayName = '-';
  let bestDayProfit = 0;
  chartData.forEach(d => {
    if (d.profit > bestDayProfit) {
      bestDayProfit = d.profit;
      const parts = d.day.split('|');
      bestDayName = parts[1] || '-';
    }
  });

  const startPrev = new Date(today);
  startPrev.setDate(today.getDate() - (range * 2) + 1);
  const endPrev = new Date(today);
  endPrev.setDate(today.getDate() - range);
  const prevPeriodLogs = logs.filter(l => {
    const logDate = new Date(l.date);
    return logDate >= startPrev && logDate <= endPrev;
  });
  const prevPeriodTotal = prevPeriodLogs.reduce((sum, l) => sum + l.total_profit, 0);

  let trendPercent = 0;
  if (prevPeriodTotal > 0) {
    trendPercent = ((currentPeriodTotal - prevPeriodTotal) / prevPeriodTotal) * 100;
  } else if (prevPeriodTotal === 0 && currentPeriodTotal > 0) {
    trendPercent = 100;
  }
  
  const isTrendUp = trendPercent >= 0;
  const trendText = prevPeriodTotal === 0 && currentPeriodTotal === 0 
    ? 'Stagnan (0%)' 
    : `${isTrendUp ? 'Meningkat' : 'Menurun'} ${trendPercent.toFixed(1)}%`;

  // Messages for the carousel
  const carouselMessages = [
    trendText,
    `Rata-rata: Rp ${averageDaily.toLocaleString('id-ID')}/hr`,
  ];
  if (bestDayProfit > 0) {
    carouselMessages.push(`Terbaik (${bestDayName}): Rp ${bestDayProfit.toLocaleString('id-ID')}`);
  }

  const animatedDateProps = useAnimatedProps(() => {
    if (!state.x.value.value) return { text: 'Hari', value: 'Hari' } as any;
    const parts = String(state.x.value.value).split('|');
    const label = parts[1] || 'Hari';
    return { text: label, value: label } as any;
  });

  const animatedProfitProps = useAnimatedProps(() => {
    let val = 0;
    const currentDay = state.x.value.value;
    if (currentDay !== null && currentDay !== undefined) {
      const match = chartData.find(d => d.day === String(currentDay));
      if (match) {
        val = match.profit;
      } else {
        val = state.y.profit.value.value || 0;
      }
    }
    let str = Math.round(val).toString();
    let res = '';
    let count = 0;
    for (let i = str.length - 1; i >= 0; i--) {
      res = str[i] + res;
      count++;
      if (count % 3 === 0 && i !== 0) {
        res = '.' + res;
      }
    }
    const txt = `Rp ${res}`;
    return { text: txt, value: txt } as any;
  }, [chartData]);

  const toggleDropdown = () => {
    setIsDropdownOpen(!isDropdownOpen);
  };

  const selectRange = (val: number) => {
    setRange(val);
    setIsDropdownOpen(false);
  };

  return (
    <View className="my-4 z-10">
      <View className="flex-row justify-between items-center mb-3 px-2 z-20">
        <Text className="text-primary font-semibold text-base">Pendapatan</Text>
        
        <View className="relative">
          <MotiPressable 
            style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }}
            onPress={toggleDropdown}
            animate={({ pressed }) => {
              'worklet'
              return {
                scale: pressed ? 0.95 : 1,
              }
            }}
          >
            <Text className="text-primary text-sm font-semibold mr-1">{currentLabel}</Text>
            {isDropdownOpen ? (
              <ChevronUp color="#888" size={16} />
            ) : (
              <ChevronDown color="#888" size={16} />
            )}
          </MotiPressable>
          
          <AnimatePresence>
            {isDropdownOpen && (
              <MotiView 
                from={{ opacity: 0, scale: 0.95, translateY: -10 }}
                animate={{ opacity: 1, scale: 1, translateY: 0 }}
                exit={{ opacity: 0, scale: 0.95, translateY: -10 }}
                transition={{ type: 'timing', duration: 200 }}
                className="absolute top-[110%] right-0 mt-1 bg-[#111] rounded-xl border border-glass-border w-32 overflow-hidden shadow-lg z-30"
              >
                {options.map((opt) => (
                  <TouchableOpacity 
                    key={opt.value} 
                    className={`py-2.5 px-3 border-b border-glass-border ${range === opt.value ? 'bg-accent-green/10' : ''}`}
                    onPress={() => selectRange(opt.value)}
                  >
                    <Text className={`text-sm ${range === opt.value ? 'text-accent-green font-semibold' : 'text-muted'}`}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
                <View className="h-[1px] bg-glass-border my-1" />
                <TouchableOpacity 
                  className="py-2.5 px-3"
                  onPress={() => {
                    setIsHistoryModalVisible(true);
                    setIsDropdownOpen(false);
                  }}
                >
                  <View className="flex-row items-center">
                    <History color="#888" size={14} className="mr-1.5" />
                    <Text className="text-muted text-sm">Lihat Riwayat</Text>
                  </View>
                </TouchableOpacity>
              </MotiView>
            )}
          </AnimatePresence>
        </View>
      </View>

      {!isDataEmpty && (
        <View className="flex-row items-center mb-4 px-1 min-h-[44px]">
          {isActive ? (
            <View className="flex-row items-center bg-glass border border-glass-border rounded-xl px-3 py-1.5">
              <View className="w-2 h-2 rounded-full bg-accent-green mr-2 shadow-[0_0_8px_rgba(0,230,118,0.8)]" />
              <AnimatedTextInput 
                animatedProps={animatedDateProps}
                editable={false}
                className="text-muted text-sm font-medium p-0 m-0 min-w-[60px] text-center" style={{ color: '#888', backgroundColor: 'transparent', textAlign: 'center' }}
              />
              <Text className="text-muted mx-1">•</Text>
              <AnimatedTextInput
                animatedProps={animatedProfitProps}
                editable={false}
                className="text-primary font-bold text-sm p-0 m-0 min-w-[80px]" style={{ color: '#FFF', backgroundColor: 'transparent' }}
              />
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row flex-1">
              <MotiView 
                layout={LinearTransition.duration(300)}
                className="flex-row items-center bg-glass border border-glass-border rounded-xl px-4 py-2 mr-2 overflow-hidden h-10"
              >
                {isTrendUp ? (
                  <TrendingUp color="#00E676" size={18} className="mr-4" />
                ) : (
                  <TrendingDown color="#FF3B30" size={18} className="mr-4" />
                )}
                <View className="justify-center h-full ml-3">
                  <TrendCarousel messages={carouselMessages} isTrendUp={isTrendUp} />
                </View>
              </MotiView>
            </ScrollView>
          )}
        </View>
      )}

      {isDataEmpty ? (
        <View className="h-56 justify-center items-center bg-glass rounded-2xl my-2">
          <Text className="text-muted text-sm">Belum ada data pendapatan untuk periode ini.</Text>
        </View>
      ) : (
        <View className="h-56 bg-glass border border-glass-border rounded-3xl p-4 my-2 overflow-hidden">
          <CartesianChart
            data={chartData}
            xKey="day"
            yKeys={["profit"]}
            domainPadding={{ top: 20, bottom: 20, left: 0, right: 0 }}
            chartPressState={state}
          >
            {({ points, chartBounds }) => (
              <>
                <VictoryLine
                  points={points.profit}
                  color="#00E676"
                  strokeWidth={3}
                  animate={{ type: "spring", stiffness: 300, damping: 20 }}
                  curveType="natural"
                />
                <Area
                  points={points.profit}
                  y0={chartBounds.bottom}
                  animate={{ type: "spring", stiffness: 300, damping: 20 }}
                  curveType="natural"
                >
                  <LinearGradient
                    start={vec(0, 0)}
                    end={vec(0, 220)}
                    colors={["rgba(0, 230, 118, 0.4)", "transparent"]}
                  />
                </Area>
                
                {isActive && (
                  <>
                    <SkiaLine
                      p1={cursorP1}
                      p2={cursorP2}
                      color="rgba(255, 255, 255, 0.15)"
                      strokeWidth={1.5}
                      style="stroke"
                    />
                    <Circle
                      cx={state.x.position}
                      cy={state.y.profit.position}
                      r={14}
                      color="rgba(0, 230, 118, 0.2)"
                    />
                    <Circle
                      cx={state.x.position}
                      cy={state.y.profit.position}
                      r={6}
                      color="#00E676"
                    />
                    <Circle
                      cx={state.x.position}
                      cy={state.y.profit.position}
                      r={3}
                      color="#FFFFFF"
                    />
                  </>
                )}
              </>
            )}
          </CartesianChart>
        </View>
      )}

      {/* History Modal */}
      <Modal
        visible={isHistoryModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsHistoryModalVisible(false)}
      >
        <View className="flex-1 bg-black/70 justify-center items-center">
          <View className="w-[85%] bg-[#111] rounded-3xl p-6 border border-glass-border">
            <Text className="text-base font-bold text-primary mb-1 text-center">Riwayat Pendapatan</Text>
            <Text className="text-muted text-xs mb-4 text-center">Periode: {currentLabel}</Text>
            
            <ScrollView className="max-h-72">
              {filteredLogs
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .map(log => (
                  <View key={log.id} className="border-b border-glass-border py-2.5">
                    <View className="flex-row justify-between items-center mb-1">
                      <Text className="text-muted text-sm font-medium">{log.date}</Text>
                      <Text className="text-accent-green font-bold text-sm">+Rp {log.total_profit.toLocaleString('id-ID')}</Text>
                    </View>
                    <View className="flex-row items-center mt-1 gap-2">
                      <View className="bg-accent-amber/10 px-2 py-0.5 rounded-md border border-accent-amber/20">
                        <Text className="text-accent-amber text-[10px] font-medium">Tips: +Rp {log.tips.toLocaleString('id-ID')}</Text>
                      </View>
                      <View className="bg-accent-red/10 px-2 py-0.5 rounded-md border border-accent-red/20">
                        <Text className="text-accent-red text-[10px] font-medium">Bensin: -Rp {log.fuel_cost.toLocaleString('id-ID')}</Text>
                      </View>
                    </View>
                  </View>
                ))}
              {filteredLogs.length === 0 && (
                <Text className="text-muted text-sm text-center py-4">Belum ada data untuk periode ini.</Text>
              )}
            </ScrollView>
            
            <View className="mt-4 items-center">
              <TouchableOpacity
                className="bg-glass py-2 px-6 rounded-xl w-full items-center"
                onPress={() => setIsHistoryModalVisible(false)}
              >
                <Text className="text-primary font-semibold">Tutup</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
});
