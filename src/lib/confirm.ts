import { Alert, Platform } from 'react-native';

export function confirm(title: string, message: string, onYes: () => void, yes = 'Hapus') {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Batal', style: 'cancel' },
    { text: yes, style: 'destructive', onPress: onYes },
  ]);
}
