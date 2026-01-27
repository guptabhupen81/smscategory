import { Slot } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SMSProvider } from '../contexts/SMSContext';
import { StatusBar } from 'expo-status-bar';
import { THEME } from '../constants/theme';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SMSProvider>
          <StatusBar style="light" backgroundColor={THEME.primary} />
          <Slot />
        </SMSProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
