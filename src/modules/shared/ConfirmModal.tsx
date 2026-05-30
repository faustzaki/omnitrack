import React from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { BlurView } from 'expo-blur';
import { MotiView } from 'moti';
import { MotiPressable } from 'moti/interactions';
import { CheckCircle2, AlertTriangle, Info, Check } from 'lucide-react-native';
import { useThemeColors } from '../../constants/theme';
import { MetallicGradient } from './MetallicGradient';

interface ConfirmModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  icon?: 'success' | 'warning' | 'info';
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  visible,
  title,
  subtitle,
  icon = 'info',
  onConfirm,
  onCancel,
  confirmText = 'Simpan',
  cancelText = 'Batal',
}) => {
  const colors = useThemeColors();
  const isDark = true; // OmniTrack design is mostly dark

  if (!visible) return null;

  const renderIcon = () => {
    switch (icon) {
      case 'success':
        return <CheckCircle2 color={colors.GREEN} size={32} />;
      case 'warning':
        return <AlertTriangle color={colors.AMBER} size={32} />;
      default:
        return <Check color={colors.TEXT_PRIMARY} size={32} />;
    }
  };

  const getIconBgColor = () => {
    switch (icon) {
      case 'success':
        return 'rgba(0, 230, 118, 0.15)';
      case 'warning':
        return 'rgba(255, 179, 0, 0.15)';
      default:
        return 'rgba(255, 255, 255, 0.1)';
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={StyleSheet.absoluteFill}>
        <BlurView intensity={80} tint={isDark ? "dark" : "light"} style={styles.overlay}>
          <MotiView
            from={{ opacity: 0, translateY: 20, scale: 0.95 }}
            animate={{ opacity: 1, translateY: 0, scale: 1 }}
            transition={{ type: 'spring', damping: 20, stiffness: 150 }}
            style={[
              styles.card,
              {
                backgroundColor: isDark ? 'rgba(20,20,20,0.95)' : 'rgba(255,255,255,0.95)',
                borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)',
              }
            ]}
          >
            <View style={[styles.iconContainer, { backgroundColor: getIconBgColor() }]}>
              {renderIcon()}
            </View>
            <Text style={[styles.title, { color: colors.TEXT_PRIMARY }]}>{title}</Text>
            {subtitle && (
              <Text style={[styles.subtitle, { color: colors.TEXT_SECONDARY }]}>
                {subtitle}
              </Text>
            )}

            <View style={styles.actions}>
              <TouchableOpacity
                style={[styles.btn, styles.btnCancel, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)' }]}
                onPress={onCancel}
                activeOpacity={0.7}
              >
                <Text style={[styles.btnTextCancel, { color: colors.TEXT_PRIMARY }]}>{cancelText}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.btn, { padding: 0, overflow: 'hidden' }]}
                onPress={onConfirm}
                activeOpacity={0.8}
              >
                <MetallicGradient style={styles.btnGradient}>
                  <Text style={styles.btnTextConfirm}>{confirmText}</Text>
                </MetallicGradient>
              </TouchableOpacity>
            </View>
          </MotiView>
        </BlurView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    padding: 24,
    borderRadius: 24,
    alignItems: 'center',
    width: '100%',
    maxWidth: 320,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  btn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
  },
  btnCancel: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnTextCancel: {
    fontWeight: '600',
  },
  btnTextConfirm: {
    color: '#050505',
    fontWeight: 'bold',
  },
});
