import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SMSProvider } from '../contexts/SMSContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SMSProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(tabs)" />
        </Stack>
      </SMSProvider>
    </SafeAreaProvider>
  );
}
