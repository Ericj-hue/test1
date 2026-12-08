import { Alert, Platform } from 'react-native';

export function alertMsg(title: string, msg: string): void {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
  else Alert.alert(title, msg);
}

export function confirmMsg(title: string, msg: string, ok: () => void, okLabel = 'OK'): void {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${msg}`)) ok();
  } else Alert.alert(title, msg, [{ text: 'Cancel', style: 'cancel' }, { text: okLabel, style: 'destructive', onPress: ok }]);
}
