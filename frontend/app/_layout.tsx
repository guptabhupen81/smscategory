import { Slot } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View } from 'react-native';
import { SMSProvider } from '../contexts/SMSContext';
import { CallLogProvider } from '../contexts/CallLogContext';
import { StatusBar } from 'expo-status-bar';
import { THEME } from '../constants/theme';

export default function RootLayout() {
  return (
    <View style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SMSProvider>
          <CallLogProvider>
            <StatusBar style="light" backgroundColor={THEME.primary} />
            <Slot />
          </CallLogProvider>
        </SMSProvider>
      </SafeAreaProvider>
    </View>
  );
}
