import { Slot } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SMSProvider } from '../contexts/SMSContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SMSProvider>
        <Slot />
      </SMSProvider>
    </SafeAreaProvider>
  );
}
