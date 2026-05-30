// app/(tabs)/ai.tsx
import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  FlatList, Platform, ActivityIndicator, Image,
  Keyboard, ScrollView, Alert, Modal
} from 'react-native';
import Animated, { useAnimatedStyle, withTiming, Easing, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { Send, Camera, Image as ImageIcon, Trash2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useNetInfo } from '@react-native-community/netinfo';

import { MetallicGradient } from '../../src/modules/shared/MetallicGradient';
import { ScreenGradient } from '../../src/modules/shared/ScreenGradient';
import { useThemeColors } from '../../src/constants/theme';
import { OmniAILogo, OmniAITypo } from '../../src/modules/shared/BrandAssets';
import { getChatHistory, insertChatMessage, updateChatMessagePreview, insertTransaction, insertGrabLog, clearChatHistory } from '../../src/services/localDb';
import { sendMessageToGemini } from '../../src/services/aiService';
import { ChatMessage } from '../../src/types';

export default function AIScreen() {
  const colors = useThemeColors();
  const isDark = true;
  const insets = useSafeAreaInsets();
  const flatListRef = useRef<FlatList>(null);
  const netInfo = useNetInfo();
  const isOffline = netInfo.isConnected === false;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{ uri: string, base64: string } | null>(null);
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [isClearDialogVisible, setClearDialogVisible] = useState(false);

  useEffect(() => {
    loadHistory();

    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => {
        setKeyboardVisible(true);
        setKeyboardHeight(e.endCoordinates.height);
      }
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setKeyboardVisible(false);
        setKeyboardHeight(0);
      }
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const animatedKeyboardStyle = useAnimatedStyle(() => {
    return {
      paddingBottom: withTiming(keyboardHeight, {
        duration: Platform.OS === 'ios' ? 250 : 150,
        easing: Easing.out(Easing.ease)
      })
    };
  }, [keyboardHeight]);

  const loadHistory = async () => {
    try {
      const history = await getChatHistory(50);
      setMessages(history);
    } catch (error) {
      console.error('Failed to load chat history', error);
    }
  };

  const handleClearChat = () => {
    setClearDialogVisible(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const confirmClearChat = async () => {
    try {
      await clearChatHistory();
      setMessages([]);
      setClearDialogVisible(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      console.error("Gagal menghapus riwayat:", error);
      Alert.alert("Error", "Gagal membersihkan obrolan.");
    }
  };

  const pickImage = async (useCamera: boolean = false) => {
    try {
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.7,
        base64: true,
      };

      let result;
      if (useCamera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          alert('Izin kamera dibutuhkan untuk memfoto struk.');
          return;
        }
        result = await ImagePicker.launchCameraAsync(options);
      } else {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          alert('Izin galeri dibutuhkan untuk memilih foto struk.');
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync(options);
      }

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        if (!asset) return;
        setAttachedImage({
          uri: asset.uri,
          base64: `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64 || ''}`
        });
      }
    } catch (error) {
      console.error('Error picking image:', error);
    }
  };

  const handleSend = async (textOverride?: string) => {
    const textToSend = textOverride || inputText.trim() || (attachedImage ? 'Tolong analisa gambar ini.' : '');
    if (!textToSend) return;

    // 1. Add User message to local state & DB
    const userMsgId = Date.now().toString();
    const userMsg: ChatMessage = {
      id: userMsgId,
      sender: 'user',
      text: textToSend,
      image_uri: attachedImage ? attachedImage.uri : null,
      created_at: new Date().toISOString(),
    };

    setMessages([userMsg, ...messages]);
    setInputText('');
    const currentAttachedImage = attachedImage;
    setAttachedImage(null);
    setIsTyping(true);

    try {
      await insertChatMessage(userMsg);

      // 2. Call AI Service
      const responseText = await sendMessageToGemini({
        text: textToSend,
        base64Image: currentAttachedImage ? currentAttachedImage.base64 : undefined
      });

      // 3. Process AI Response (check for JSON action later, for now just text)
      // Basic check for ```json block
      const jsonMatch = responseText.match(/```json\s*([\s\S]*?)\s*```/);
      let previewData = null;
      let cleanText = responseText;

      if (jsonMatch && jsonMatch[1]) {
        previewData = jsonMatch[1]; // The raw JSON string
        cleanText = responseText.replace(/```json\s*([\s\S]*?)\s*```/g, '').trim();
        if (!cleanText) {
          cleanText = 'Saya mendeteksi transaksi, silakan konfirmasi draf berikut:';
        }
      }

      const aiMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'ai',
        text: cleanText,
        is_preview: previewData ? 1 : 0,
        preview_data: previewData,
        created_at: new Date().toISOString(),
      };

      setMessages(prev => [aiMsg, ...prev]);
      await insertChatMessage(aiMsg);

    } catch (error: any) {
      console.error(error);
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'ai',
        text: `Error: ${error.message}`,
        created_at: new Date().toISOString(),
      };
      setMessages(prev => [errorMsg, ...prev]);
      await insertChatMessage(errorMsg);
    } finally {
      setIsTyping(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const handleConfirmAction = async (msgId: string, previewDataRaw: string, isConfirm: boolean) => {
    try {
      if (isConfirm) {
        const payload = JSON.parse(previewDataRaw);

        if (payload.action === 'record_transaction') {
          await insertTransaction({
            id: Date.now().toString(),
            user_id: 'default-user',
            type: payload.data.type,
            amount: Number(payload.data.amount),
            category: payload.data.category,
            note: payload.data.note || '',
            date: new Date().toISOString().split('T')[0] || '',
          });
        } else if (payload.action === 'record_grab') {
          await insertGrabLog({
            id: Date.now().toString(),
            user_id: 'default-user',
            date: new Date().toISOString().split('T')[0] || '',
            net_income: Number(payload.data.net_income),
            tips: Number(payload.data.tips),
            fuel_cost: Number(payload.data.fuel_cost),
            note: payload.data.note || '',
          });
        }

        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }

      // Update local state to hide preview
      setMessages(prev => prev.map(m => m.id === msgId ? { ...m, is_preview: 0 } : m));
      await updateChatMessagePreview(msgId, false);

      // Add system confirmation message
      const systemMsg: ChatMessage = {
        id: Date.now().toString(),
        sender: 'ai',
        text: isConfirm ? "✅ Transaksi berhasil disimpan ke database!" : "❌ Pencatatan dibatalkan.",
        created_at: new Date().toISOString(),
      };
      setMessages(prev => [systemMsg, ...prev]);
      await insertChatMessage(systemMsg);

    } catch (error) {
      console.error('Error confirming action:', error);
      alert('Terjadi kesalahan saat memproses data.');
    }
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isUser = item.sender === 'user';

    return (
      <Animated.View entering={FadeInDown.springify().damping(20).stiffness(90)} style={[styles.messageRow, isUser ? styles.messageRowUser : styles.messageRowAi]}>
        {!isUser && (
          <View style={[styles.avatar, { backgroundColor: `${colors.GRAY}20`, padding: 4 }]}>
            <OmniAILogo width={16} height={19} />
          </View>
        )}

        <View style={[
          styles.bubble,
          {
            backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
            borderWidth: 1,
            borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
          }
        ]}>
          {item.image_uri ? (
            <Image
              source={{ uri: item.image_uri }}
              style={{ width: 220, height: 220, borderRadius: 12, marginBottom: 8 }}
              resizeMode="cover"
            />
          ) : null}
          <Text style={[styles.messageText, { color: colors.TEXT_PRIMARY }]}>
            {item.text}
          </Text>

          {item.is_preview && item.preview_data ? (() => {
            try {
              const data = JSON.parse(item.preview_data);
              const isGrab = data.action === 'record_grab';
              const isIncome = isGrab || data.data.type === 'income';
              const title = isGrab ? 'Catat Log Grab' : 'Catat Transaksi';

              return (
                <View style={[styles.previewCard, { backgroundColor: isDark ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.5)' }]}>
                  <Text style={[styles.previewTitle, { color: colors.TEXT_PRIMARY }]}>{title}</Text>

                  {isGrab ? (
                    <>
                      <Text style={[styles.previewDetail, { color: colors.TEXT_SECONDARY }]}>Pendapatan Bersih: Rp {Number(data.data.net_income).toLocaleString('id-ID')}</Text>
                      <Text style={[styles.previewDetail, { color: colors.TEXT_SECONDARY }]}>Tips: Rp {Number(data.data.tips).toLocaleString('id-ID')}</Text>
                      <Text style={[styles.previewDetail, { color: colors.TEXT_SECONDARY }]}>Bensin: Rp {Number(data.data.fuel_cost).toLocaleString('id-ID')}</Text>
                    </>
                  ) : (
                    <>
                      <Text style={[styles.previewDetail, { color: colors.TEXT_SECONDARY }]}>Tipe: <Text style={{ color: isIncome ? colors.GREEN : colors.RED, fontWeight: 'bold' }}>{isIncome ? 'Pemasukan' : 'Pengeluaran'}</Text></Text>
                      <Text style={[styles.previewDetail, { color: colors.TEXT_SECONDARY }]}>Nominal: Rp {Number(data.data.amount).toLocaleString('id-ID')}</Text>
                      <Text style={[styles.previewDetail, { color: colors.TEXT_SECONDARY }]}>Kategori: {data.data.category}</Text>
                    </>
                  )}

                  {data.data.note && (
                    <Text style={[styles.previewDetail, { color: colors.TEXT_SECONDARY, fontStyle: 'italic', marginTop: 4 }]}>"{data.data.note}"</Text>
                  )}

                  <View style={styles.previewActions}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { flex: 1, backgroundColor: 'rgba(255,82,82,0.1)', height: 40, justifyContent: 'center', alignItems: 'center', paddingVertical: 0 }]}
                      onPress={() => handleConfirmAction(item.id, item.preview_data!, false)}
                    >
                      <Text style={{ color: colors.RED, fontWeight: '600' }}>Batal</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionBtn, { flex: 1, padding: 0, paddingHorizontal: 0, paddingVertical: 0, overflow: 'hidden', height: 40 }]}
                      onPress={() => handleConfirmAction(item.id, item.preview_data!, true)}
                    >
                      <MetallicGradient style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: '#050505', fontWeight: 'bold' }}>Simpan</Text>
                      </MetallicGradient>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            } catch (e) {
              return null;
            }
          })() : null}

        </View>
      </Animated.View>
    );
  };

  return (
    <ScreenGradient style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 16, borderBottomColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }]}>
        <View style={styles.headerTitleContainer}>
          <OmniAILogo width={20} height={24} />
          <OmniAITypo width={62} height={15} style={{ marginLeft: 6 }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={styles.quotaText}>Gemini Flash (Gratis)</Text>
          {messages.length > 0 && (
            <TouchableOpacity
              onPress={handleClearChat}
              style={{ padding: 6, backgroundColor: 'rgba(255,82,82,0.15)', borderRadius: 8 }}
            >
              <Trash2 color={colors.RED} size={18} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <Animated.View style={[{ flex: 1 }, animatedKeyboardStyle]}>
        {messages.length === 0 && !isTyping ? (
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} showsVerticalScrollIndicator={false}>
            <View style={styles.welcomeContainer}>
              <View style={[styles.welcomeIconContainer, { backgroundColor: `${colors.GRAY}15` }]}>
                <OmniAILogo width={37} height={44} />
              </View>
              <View style={{ marginBottom: 12 }}>
                <OmniAITypo width={100} height={24} />
              </View>
              <Text style={[styles.welcomeTitle, { color: colors.TEXT_PRIMARY }]}>Halo! Ada yang bisa dibantu?</Text>
              <Text style={[styles.welcomeSubtitle, { color: colors.TEXT_SECONDARY }]}>
                Saya bisa mencatat transaksi, menganalisa struk, atau memberi saran. Coba ketik atau pilih saran di bawah:
              </Text>

              <View style={styles.suggestionsGrid}>
                {[
                  "Catat makan siang 35rb",
                  "Log Grab bersih 150rb",
                  "Tips berhemat bulan ini",
                  "Buatkan rencana budget"
                ].map((prompt, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.suggestionCard, {
                      backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)',
                      borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'
                    }]}
                    onPress={() => handleSend(prompt)}
                  >
                    <Text style={[styles.suggestionText, { color: colors.TEXT_SECONDARY }]}>"{prompt}"</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </ScrollView>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            contentContainerStyle={[styles.listContent, { paddingBottom: 100 }]} // padding for bottom nav
            inverted // To start from bottom
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={isTyping ? (
              <View style={[styles.messageRow, styles.messageRowAi, { marginTop: 16 }]}>
                <View style={[styles.avatar, { backgroundColor: `${colors.GRAY}20`, padding: 4 }]}>
                  <OmniAILogo width={16} height={19} />
                </View>
                <View style={[styles.bubble, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)' }]}>
                  <ActivityIndicator size="small" color={colors.GRAY} />
                </View>
              </View>
            ) : null}
          />
        )}

        {/* Image Attachment Preview */}
        {attachedImage && (
          <View style={{ paddingHorizontal: 16, paddingBottom: 8, flexDirection: 'row' }}>
            <View style={{ position: 'relative', borderRadius: 12, overflow: 'hidden' }}>
              <Image source={{ uri: attachedImage.uri }} style={{ width: 60, height: 60 }} />
              <TouchableOpacity
                style={{ position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 10, padding: 2 }}
                onPress={() => setAttachedImage(null)}
              >
                <Text style={{ color: '#FFF', fontSize: 10, fontWeight: 'bold' }}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Input Area Wrapper */}
        <BlurView
          intensity={80}
          tint={isDark ? "dark" : "light"}
          style={[{
            borderTopWidth: 1,
            borderTopColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
          }]}
        >
          {/* Quick Suggestion Chips (Visible if there's history and not typing) */}
          {messages.length > 0 && inputText.length === 0 && !isKeyboardVisible && !attachedImage && (
            <View style={{ marginTop: 12 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
                {["Catat makan 35rb", "Log Grab 150rb", "Tips berhemat", "Analisa pengeluaran"].map((prompt, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.chipBtn, {
                      backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
                      borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'
                    }]}
                    onPress={() => setInputText(prompt)}
                  >
                    <Text style={[styles.chipText, { color: colors.TEXT_SECONDARY }]}>{prompt}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          <View style={[
            styles.inputContainer,
            {
              borderTopWidth: 0,
              paddingBottom: isKeyboardVisible
                ? 16
                : Math.max(insets.bottom, 16) + 80
            }
          ]}>
            <TouchableOpacity style={styles.iconButton} onPress={() => pickImage(true)} disabled={isOffline}>
              <Camera color={isOffline ? colors.TEXT_TERTIARY : colors.TEXT_SECONDARY} size={24} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconButton} onPress={() => pickImage(false)} disabled={isOffline}>
              <ImageIcon color={isOffline ? colors.TEXT_TERTIARY : colors.TEXT_SECONDARY} size={24} />
            </TouchableOpacity>

            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
                  color: colors.TEXT_PRIMARY,
                  borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)'
                }
              ]}
              placeholder={isOffline ? "Menunggu koneksi..." : "Ketik pesan..."}
              placeholderTextColor={colors.TEXT_TERTIARY}
              value={inputText}
              onChangeText={setInputText}
              editable={!isOffline}
              multiline
              maxLength={500}
            />

            <TouchableOpacity
              style={[styles.sendButton, (!inputText.trim() && !attachedImage || isOffline) && { opacity: 0.5 }]}
              disabled={(!inputText.trim() && !attachedImage) || isTyping || isOffline}
              onPress={() => handleSend()}
            >
              <MetallicGradient style={{ width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' }}>
                <Send color="#050505" size={20} style={{ marginRight: 2 }} />
              </MetallicGradient>
            </TouchableOpacity>
          </View>
        </BlurView>

        {/* Offline Warning Overlay */}
        {isOffline && (
          <View style={StyleSheet.absoluteFill}>
            <BlurView intensity={30} tint="dark" style={styles.offlineOverlay}>
              <View style={[styles.offlineCard, { backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF' }]}>
                <Text style={[styles.offlineTitle, { color: colors.TEXT_PRIMARY }]}>Kamu Sedang Offline</Text>
                <Text style={[styles.offlineDesc, { color: colors.TEXT_SECONDARY }]}>
                  Fitur AI Advisor memerlukan koneksi internet untuk dapat digunakan.
                </Text>
              </View>
            </BlurView>
          </View>
        )}
        {/* Custom Clear Chat Modal */}
        <Modal
          visible={isClearDialogVisible}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setClearDialogVisible(false)}
        >
          <View style={StyleSheet.absoluteFill}>
            <BlurView intensity={80} tint={isDark ? "dark" : "light"} style={styles.offlineOverlay}>
              <Animated.View entering={FadeInDown.duration(200)} style={[styles.offlineCard, { backgroundColor: isDark ? 'rgba(20,20,20,0.95)' : 'rgba(255,255,255,0.95)', borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)', borderWidth: 1 }]}>
                <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(255,82,82,0.15)', justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
                  <Trash2 color={colors.RED} size={32} />
                </View>
                <Text style={[styles.offlineTitle, { color: colors.TEXT_PRIMARY }]}>Bersihkan Obrolan?</Text>
                <Text style={[styles.offlineDesc, { color: colors.TEXT_SECONDARY, marginBottom: 24 }]}>
                  Seluruh riwayat pesan dengan OmniAI akan dihapus. Aksi ini tidak dapat dibatalkan.
                </Text>

                <View style={{ flexDirection: 'row', gap: 12, width: '100%' }}>
                  <TouchableOpacity
                    style={{ flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)', alignItems: 'center' }}
                    onPress={() => setClearDialogVisible(false)}
                  >
                    <Text style={{ color: colors.TEXT_PRIMARY, fontWeight: '600' }}>Batal</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={{ flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: colors.RED, alignItems: 'center' }}
                    onPress={confirmClearChat}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>Hapus</Text>
                  </TouchableOpacity>
                </View>
              </Animated.View>
            </BlurView>
          </View>
        </Modal>
      </Animated.View>
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  quotaText: {
    fontSize: 12,
    color: '#E4E4E7',
    fontWeight: '500',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  messageRow: {
    flexDirection: 'row',
    marginBottom: 24, // increased spacing
    maxWidth: '85%',
  },
  messageRowUser: {
    alignSelf: 'flex-end',
  },
  messageRowAi: {
    alignSelf: 'flex-start',
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    marginTop: 4,
  },
  bubble: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
  },
  previewCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  previewTitle: {
    fontWeight: 'bold',
    fontSize: 14,
    marginBottom: 8,
  },
  previewDetail: {
    fontSize: 13,
    marginBottom: 4,
  },
  previewActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 12,
  },
  actionBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
  },
  iconButton: {
    padding: 10,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    marginHorizontal: 8,
    fontSize: 15,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  offlineOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  offlineCard: {
    padding: 24,
    borderRadius: 20,
    alignItems: 'center',
    width: '100%',
    maxWidth: 320,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  offlineTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  offlineDesc: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  welcomeContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  welcomeIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  welcomeTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  welcomeSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  suggestionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
  },
  suggestionCard: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  suggestionText: {
    fontSize: 13,
    fontWeight: '500',
  },
  chipBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
  },
});
