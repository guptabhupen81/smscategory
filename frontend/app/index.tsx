import { useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useSMS } from '../contexts/SMSContext';

export default function Index() {
  const router = useRouter();
  const { loading } = useSMS();

  useEffect(() => {
    if (!loading) {
      // Automatically navigate to conversations tab
      router.replace('/(tabs)/conversations');
    }
  }, [loading]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#007AFF" />
      <Text style={styles.text}>Loading SMS SmartView...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    marginTop: 16,
    fontSize: 16,
    color: '#8E8E93',
  },
});
