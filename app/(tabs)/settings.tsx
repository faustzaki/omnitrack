// app/(tabs)/settings.tsx
import React, { useState, useRef } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Alert, ActivityIndicator, Dimensions, FlatList, Modal } from 'react-native';
import { useSettingsStore } from '../../src/stores/settingsStore';
import { GlassCard } from '../../src/modules/shared/GlassCard';
import { ScreenGradient } from '../../src/modules/shared/ScreenGradient';
import { Feather } from '@expo/vector-icons';
import { clearAllData, upsertSettings, getPendingSync } from '../../src/services/localDb';
import * as Haptics from 'expo-haptics';
import { toast } from '../../src/lib/toast';
import { flushToSupabase } from '../../src/services/syncQueue';
import { supabase } from '../../src/services/supabase';
import { exportBackupData, importBackupData } from '../../src/services/dataBackup';
import * as WebBrowser from 'expo-web-browser';
import { MotiView } from 'moti';
import { Image } from 'expo-image';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const AI_PERSONALITIES = [
  { id: 'bijak', title: 'Pelatih Bijak', icon: 'star', color: '#00E676', desc: 'Ramah, suportif, dan penuh motivasi. Menggunakan bahasa gaul/santai.', quote: '"Hebat! Pertahankan langkah hematmu hari ini!"' },
  { id: 'galak', title: 'Akuntan Galak', icon: 'briefcase', color: '#FF4444', desc: 'Tegas, disiplin tinggi, tidak basa-basi. Akan memarahi jika boros.', quote: '"Mau kaya atau mau bergaya? Kurangi pengeluaran itu!"' },
  { id: 'sarkastik', title: 'Kritikus Sarkastik', icon: 'smile', color: '#FFA000', desc: 'Humoris, jenaka, dan suka me-roasting pengeluaran borosmu.', quote: '"Wah, kopi 50rb lagi? Dompetmu sedang menangis di pojokan tuh."' },
  { id: 'curhat', title: 'Teman Curhat', icon: 'heart', color: '#3B82F6', desc: 'Empatik, hangat, mendengarkan keluh kesah tanpa menghakimi.', quote: '"Tidak apa-apa, pengeluaran itu wajar kok. Mari kita atur kembali pelan-pelan ya."' }
];

export default function SettingsScreen() {
  const {
    userName,
    navbarOrder,
    setUserName,
    setNavbarOrder,
    dailyTarget,
    grabTarget,
    hapticEnabled,
    setHapticEnabled,
    aiPersonality,
    setAiPersonality
  } = useSettingsStore();

  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isLicenseModalVisible, setIsLicenseModalVisible] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  React.useEffect(() => {
    checkPendingSync();
  }, []);

  const checkPendingSync = async () => {
    try {
      const tables = ['transactions', 'grab_logs', 'tasks', 'saving_goals', 'saving_records', 'settings'];
      let total = 0;
      for (const t of tables) {
        const p = await getPendingSync(t as any);
        total += p.length;
      }
      setPendingSyncCount(total);
    } catch (e) {}
  };

  const handleForceSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      await flushToSupabase();
      if (hapticEnabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success('Sinkronisasi selesai!');
      checkPendingSync();
    } catch (e) {
      if (hapticEnabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error('Gagal sinkronisasi.');
    } finally {
      setIsSyncing(false);
    }
  };

  const syncSettingsToDb = async (newSettings: any) => {
    try {
      const userRes = await supabase.auth.getUser();
      const userId = userRes.data.user?.id || 'default-user';
      await upsertSettings({
        id: 'user_settings',
        user_id: userId,
        daily_target: newSettings.dailyTarget ?? dailyTarget,
        grab_target: newSettings.grabTarget ?? grabTarget,
        haptic_enabled: newSettings.hapticEnabled ?? hapticEnabled
      });
      checkPendingSync();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteAllData = () => {
    Alert.alert(
      '⚠️ Hapus Semua Data',
      'Apakah Anda yakin ingin menghapus SEMUA data?\n\nIni akan menghapus:\n• Semua transaksi\n• Semua log Grab\n• Semua tugas\n• Semua target tabungan\n• Semua riwayat chat AI\n\nTindakan ini TIDAK BISA dibatalkan!',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Ya, Hapus Semua',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              '🚨 Konfirmasi Terakhir',
              'Data yang dihapus tidak bisa dikembalikan. Lanjutkan?',
              [
                { text: 'Batal', style: 'cancel' },
                {
                  text: 'HAPUS SEKARANG',
                  style: 'destructive',
                  onPress: async () => {
                    setIsDeleting(true);
                    setDeleteSuccess(false);
                    try {
                      await clearAllData();
                      setDeleteSuccess(true);
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      toast.success('Semua data telah dihapus.');
                      setTimeout(() => setDeleteSuccess(false), 3000);
                    } catch (e) {
                      const msg = e instanceof Error ? e.message : 'Unknown error';
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
                      toast.error(`Terjadi kesalahan: ${msg}`);
                    } finally {
                      setIsDeleting(false);
                    }
                  },
                },
              ],
            );
          },
        },
      ],
    );
  };

  const moveItem = (index: number, direction: 'left' | 'right') => {
    const newOrder = [...navbarOrder];
    const targetIndex = direction === 'left' ? index - 1 : index + 1;

    if (targetIndex >= 0 && targetIndex < newOrder.length) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const temp = newOrder[index]!;
      newOrder[index] = newOrder[targetIndex]!;
      newOrder[targetIndex] = temp;
      setNavbarOrder(newOrder);
    }
  };

  const handleSelectPersonality = (id: string) => {
    Haptics.selectionAsync();
    setAiPersonality(id as any);
    toast.success('Kepribadian AI berhasil diperbarui!');
  };

  const openRepo = async () => {
    await WebBrowser.openBrowserAsync('https://github.com/faust/omnitrack'); 
  };

  return (
    <ScreenGradient>
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 128 }} showsVerticalScrollIndicator={false}>
        <Text className="text-3xl font-extrabold text-primary mb-6 mt-8">Pengaturan</Text>

        {/* PROFIL */}
        <View className="mb-6">
          <Text className="text-xs font-semibold text-secondary mb-2 uppercase tracking-wider">Profil</Text>
          <GlassCard className="mb-3">
            <View className="flex-row items-center mb-2">
              <View className="w-8 h-8 rounded-full bg-glass border border-glass-border items-center justify-center mr-3">
                <Feather name="user" color="#FFFFFF" size={16} />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-medium text-primary">Nama Pengguna</Text>
                <Text className="text-[10px] text-muted mt-0.5">Nama tampilan di aplikasi</Text>
              </View>
            </View>
            <TextInput
              className="h-12 rounded-xl px-4 mt-2 text-sm text-primary bg-glass border border-glass-border"
              placeholder="Masukkan nama Anda"
              placeholderTextColor="#666"
              value={userName}
              onChangeText={setUserName}
            />
          </GlassCard>
        </View>

        {/* AI PERSONALITY CAROUSEL */}
        <View className="mb-6">
          <Text className="text-xs font-semibold text-secondary mb-2 uppercase tracking-wider">AI Advisor Personality</Text>
          <Text className="text-xs text-muted mb-3">Geser untuk memilih gaya bicara asisten keuangan cerdasmu.</Text>
          
          <FlatList
            ref={flatListRef}
            data={AI_PERSONALITIES}
            keyExtractor={item => item.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={SCREEN_WIDTH * 0.75 + 16}
            decelerationRate="fast"
            contentContainerStyle={{ paddingRight: 32 }}
            renderItem={({ item }) => {
              const isActive = aiPersonality === item.id;
              return (
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={() => handleSelectPersonality(item.id)}
                  style={{ width: SCREEN_WIDTH * 0.75, marginRight: 16 }}
                >
                  <MotiView
                    animate={{
                      scale: isActive ? 1 : 0.95,
                      opacity: isActive ? 1 : 0.6
                    }}
                    transition={{ type: 'spring', damping: 20, stiffness: 200 }}
                  >
                    <GlassCard className={`p-4 rounded-3xl overflow-hidden border ${isActive ? '' : 'border-glass-border'}`} style={isActive ? { borderColor: item.color } : {}}>
                      <View className="flex-row items-center mb-3">
                        <View className="w-10 h-10 rounded-full items-center justify-center mr-3 bg-glass" style={isActive ? { backgroundColor: `${item.color}25` } : {}}>
                          <Feather name={item.icon as any} color={isActive ? item.color : '#FFF'} size={20} />
                        </View>
                        <View className="flex-1">
                          <Text className={`font-bold text-base ${isActive ? '' : 'text-primary'}`} style={isActive ? { color: item.color } : {}}>{item.title}</Text>
                          {isActive && <Text className="text-[10px] font-semibold mt-0.5" style={{ color: item.color }}>Sedang Aktif</Text>}
                        </View>
                      </View>
                      <Text className="text-xs text-secondary leading-relaxed mb-3">{item.desc}</Text>
                      <View className="bg-black/30 p-3 rounded-lg border border-white/5">
                        <Text className="text-xs text-muted italic">{item.quote}</Text>
                      </View>
                    </GlassCard>
                  </MotiView>
                </TouchableOpacity>
              );
            }}
          />
        </View>

        {/* DATA BACKUP & RESTORE */}
        <View className="mb-6">
          <Text className="text-xs font-semibold text-secondary mb-2 uppercase tracking-wider">Manajemen Data Offline</Text>
          <Text className="text-xs text-muted mb-3">Amankan data Anda dengan mengekspor atau mengimpor file cadangan JSON lokal.</Text>
          
          <View className="flex-row gap-4 mt-2">
            <TouchableOpacity 
              className="flex-1 rounded-3xl border border-glass-border py-6 items-center justify-center"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)' }}
              activeOpacity={0.8}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                exportBackupData();
              }}
            >
              <Feather name="file" color="#00E676" size={28} style={{ marginBottom: 12 }} />
              <Text className="text-primary text-sm font-semibold">Ekspor Data</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              className="flex-1 rounded-3xl border border-glass-border py-6 items-center justify-center"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)' }}
              activeOpacity={0.8}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                importBackupData(() => {
                  checkPendingSync();
                });
              }}
            >
              <Feather name="download" color="#FFA000" size={28} style={{ marginBottom: 12 }} />
              <Text className="text-primary text-sm font-semibold">Impor Data</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* SYSTEM */}
        <View className="mb-6">
          <Text className="text-xs font-semibold text-secondary mb-2 uppercase tracking-wider">Sistem</Text>
          <GlassCard>
            <View className="flex-row justify-between items-center py-1">
              <View className="flex-1 mr-4">
                <Text className="text-sm font-medium text-primary">Haptic Feedback</Text>
                <Text className="text-[10px] text-muted mt-0.5">Getaran saat berinteraksi dengan UI</Text>
              </View>
              <TouchableOpacity
                className={`w-12 h-6 rounded-full justify-center px-1 ${hapticEnabled ? 'bg-accent-green' : 'bg-glass-border'}`}
                onPress={() => {
                  const newVal = !hapticEnabled;
                  setHapticEnabled(newVal);
                  if (newVal) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  syncSettingsToDb({ hapticEnabled: newVal });
                }}
              >
                <View className={`w-4 h-4 bg-white rounded-full ${hapticEnabled ? 'self-end' : 'self-start'}`} />
              </TouchableOpacity>
            </View>
          </GlassCard>
        </View>

        {/* SYNC & CLOUD */}
        <View className="mb-6">
          <Text className="text-xs font-semibold text-secondary mb-2 uppercase tracking-wider">Cloud Sync</Text>
          <GlassCard>
            <View className="flex-row justify-between items-center mb-4">
              <View>
                <Text className="text-sm font-medium text-primary mb-1">Status Antrean</Text>
                <Text className="text-xs text-muted">
                  {pendingSyncCount > 0 ? `${pendingSyncCount} data belum tersinkronisasi` : 'Semua data telah sinkron'}
                </Text>
              </View>
              <View className={`w-3 h-3 rounded-full ${pendingSyncCount > 0 ? 'bg-accent-amber' : 'bg-accent-green'}`} />
            </View>
            
            <TouchableOpacity
              className={`flex-row items-center justify-center bg-glass border border-glass-border py-3 rounded-xl ${isSyncing ? 'opacity-60' : ''}`}
              onPress={handleForceSync}
              disabled={isSyncing}
            >
              {isSyncing ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <Text className="text-primary text-sm font-semibold">Paksa Sinkronisasi (Force Sync)</Text>
              )}
            </TouchableOpacity>
          </GlassCard>
        </View>

        {/* NAVIGATION */}
        <View className="mb-6">
          <Text className="text-xs font-semibold text-secondary mb-2 uppercase tracking-wider">Urutan Menu Navbar</Text>
          <Text className="text-xs text-muted mb-3">Gunakan panah untuk mengatur urutan menu di bottom nav.</Text>

          <GlassCard>
            {navbarOrder.map((item, index) => (
              <View key={item} className={`flex-row justify-between items-center py-3 px-2 ${index === navbarOrder.length - 1 ? '' : 'border-b border-glass-border'}`}>
                <Text className="text-sm font-medium text-primary">{item}</Text>
                <View className="flex-row">
                  <TouchableOpacity
                    className={`w-8 h-8 rounded-full bg-glass border border-glass-border items-center justify-center ml-2 ${index === 0 ? 'opacity-30' : ''}`}
                    onPress={() => moveItem(index, 'left')}
                    disabled={index === 0}
                  >
                    <Feather name="arrow-left" color={index === 0 ? '#444' : '#FFF'} size={16} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    className={`w-8 h-8 rounded-full bg-glass border border-glass-border items-center justify-center ml-2 ${index === navbarOrder.length - 1 ? 'opacity-30' : ''}`}
                    onPress={() => moveItem(index, 'right')}
                    disabled={index === navbarOrder.length - 1}
                  >
                    <Feather name="arrow-right" color={index === navbarOrder.length - 1 ? '#444' : '#FFF'} size={16} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </GlassCard>
        </View>

        {/* DANGER ZONE — Delete All Data */}
        <View className="mt-4 pt-4 border-t border-accent-red/20 mb-6">
          <Text className="text-xs font-semibold text-accent-red mb-2 uppercase tracking-wider">🧪 Zona Testing</Text>
          <Text className="text-xs text-muted mb-3">
            Tombol di bawah ini untuk keperluan testing. Hati-hati!
          </Text>

          <GlassCard className="border-accent-red/30 bg-accent-red/5">
            <View className="gap-3">
              <View className="flex-row items-start">
                <Feather name="alert-triangle" color="#FF4444" size={20} style={{ marginRight: 12 }} />
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-accent-red mb-1">Hapus Semua Data</Text>
                  <Text className="text-xs text-muted leading-tight">
                    Menghapus seluruh transaksi, log Grab, tugas, tabungan, dan riwayat chat. Tidak bisa dikembalikan.
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                className={`flex-row items-center justify-center bg-accent-red/80 py-3 px-5 rounded-xl ${isDeleting ? 'opacity-60' : ''}`}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  handleDeleteAllData();
                }}
                disabled={isDeleting}
                activeOpacity={0.7}
              >
                {isDeleting ? (
                  <ActivityIndicator color="#FFF" size="small" />
                ) : (
                  <>
                    <Feather name="trash-2" color="#FFF" size={16} style={{ marginRight: 8 }} />
                    <Text className="text-white text-sm font-semibold tracking-tight">Hapus Semua Data</Text>
                  </>
                )}
              </TouchableOpacity>

              {deleteSuccess && (
                <Text className="text-accent-green text-xs text-center font-medium mt-1">✅ Semua data berhasil dihapus!</Text>
              )}
            </View>
          </GlassCard>
        </View>

        {/* APP INFO FOOTER */}
        <View className="mt-6 mb-8 items-center">
          <Image 
            source={require('../../assets/images/Omnitrack Logo.svg')} 
            style={{ width: 64, height: 64, marginBottom: 16 }} 
            contentFit="contain"
            transition={300}
          />
          <Image 
            source={require('../../assets/images/OmniTrack Typo.svg')} 
            style={{ width: 140, height: 24, marginBottom: 8 }} 
            contentFit="contain"
          />
          <Text className="text-[10px] text-secondary tracking-widest uppercase mb-8">Versi 1.0.0 (Build 1)</Text>
          
          <View className="flex-row justify-center w-full gap-4 mb-8">
            <TouchableOpacity 
              className="flex-row items-center justify-center bg-glass border border-glass-border py-2 px-5 rounded-full"
              onPress={() => setIsLicenseModalVisible(true)}
            >
              <Feather name="shield" color="#888" size={14} style={{ marginRight: 8 }} />
              <Text className="text-xs font-medium text-primary">Lisensi</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              className="flex-row items-center justify-center bg-glass border border-glass-border py-2 px-5 rounded-full"
              onPress={openRepo}
            >
              <Feather name="github" color="#888" size={14} style={{ marginRight: 8 }} />
              <Text className="text-xs font-medium text-primary">Repositori</Text>
            </TouchableOpacity>
          </View>
          
          <Text className="text-xs text-center text-muted leading-relaxed opacity-80 px-4">
            Aplikasi Manajemen Keuangan Pribadi & Logistik Kendaraan.{"\n"}
            Dikembangkan untuk efisiensi pelacakan finansial harian Anda.
          </Text>
          <Text className="text-[10px] text-center text-muted mt-3 opacity-50 font-medium">
            Hak Cipta © 2026 Faust & Gemini
          </Text>
        </View>

      </ScrollView>

      {/* LICENSE MODAL */}
      <Modal
        visible={isLicenseModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsLicenseModalVisible(false)}
      >
        <View className="flex-1 bg-black/70 justify-center items-center px-6">
          <View 
            className="w-full bg-[#111] rounded-3xl p-6 border border-glass-border max-h-[70%]"
          >
            <View className="flex-row items-center justify-center mb-4">
              <Feather name="shield" color="#FFF" size={24} style={{ marginRight: 12 }} />
              <Text className="text-xl font-bold text-primary">Lisensi MIT</Text>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} className="mb-6">
              <Text className="text-xs text-secondary leading-relaxed text-justify">
                Copyright (c) 2026 Faust & Gemini AI
                {'\n\n'}
                Permission is hereby granted, free of charge, to any person obtaining a copy
                of this software and associated documentation files (the "Software"), to deal
                in the Software without restriction, including without limitation the rights
                to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
                copies of the Software, and to permit persons to whom the Software is
                furnished to do so, subject to the following conditions:
                {'\n\n'}
                The above copyright notice and this permission notice shall be included in all
                copies or substantial portions of the Software.
                {'\n\n'}
                THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
                IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
                FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
                AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
                LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
                OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
                SOFTWARE.
              </Text>
            </ScrollView>
            <TouchableOpacity
              className="bg-accent-green/20 py-3 rounded-xl border border-accent-green/30 items-center"
              onPress={() => setIsLicenseModalVisible(false)}
            >
              <Text className="text-accent-green font-bold">Tutup</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </ScreenGradient>
  );
}
