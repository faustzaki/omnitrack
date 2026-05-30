import { Platform, Alert } from 'react-native';
import { toast as sonnerToast } from 'sonner-native';

export const toast = {
  success: (msg: string) => {
    if (Platform.OS === 'web') {
      Alert.alert('Sukses', msg);
    } else {
      try {
        sonnerToast.success(msg);
      } catch (e) {
        Alert.alert('Sukses', msg);
      }
    }
  },
  error: (msg: string) => {
    if (Platform.OS === 'web') {
      Alert.alert('Error', msg);
    } else {
      try {
        sonnerToast.error(msg);
      } catch (e) {
        Alert.alert('Error', msg);
      }
    }
  },
  info: (msg: string) => {
    if (Platform.OS === 'web') {
      Alert.alert('Info', msg);
    } else {
      try {
        sonnerToast.info(msg);
      } catch (e) {
        Alert.alert('Info', msg);
      }
    }
  }
};
