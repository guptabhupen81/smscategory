import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useSMS } from '../contexts/SMSContext';

export default function Index() {
  const router = useRouter();
  const { hasPermission, requestPermission, loading } = useSMS();

  useEffect(() => {
    if (hasPermission && !loading) {
      router.replace('/(tabs)/all');
    }
  }, [hasPermission, loading]);

  const handleGetStarted = async () => {
    if (Platform.OS !== 'android') {
      // For web/iOS, go directly to demo mode
      router.replace('/(tabs)/all');
      return;
    }

    const granted = await requestPermission();
    if (granted) {
      router.replace('/(tabs)/all');
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <MaterialIcons name="inbox" size={64} color="#007AFF" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <MaterialIcons name="inbox" size={120} color="#007AFF" />
        <Text style={styles.title}>SMS Organizer</Text>
        <Text style={styles.subtitle}>
          Automatically organize your messages into categories:
        </Text>
        
        <View style={styles.featureList}>
          <View style={styles.featureItem}>
            <MaterialIcons name="lock" size={24} color="#007AFF" />
            <Text style={styles.featureText}>OTP - One-time passwords</Text>
          </View>
          
          <View style={styles.featureItem}>
            <MaterialIcons name="account-balance-wallet" size={24} color="#007AFF" />
            <Text style={styles.featureText}>Transact - Financial messages</Text>
          </View>
          
          <View style={styles.featureItem}>
            <MaterialIcons name="local-offer" size={24} color="#007AFF" />
            <Text style={styles.featureText}>Promo - Offers and deals</Text>
          </View>
          
          <View style={styles.featureItem}>
            <MaterialIcons name="person" size={24} color="#007AFF" />
            <Text style={styles.featureText}>Personal - From contacts</Text>
          </View>
          
          <View style={styles.featureItem}>
            <MaterialIcons name="more-horiz" size={24} color="#007AFF" />
            <Text style={styles.featureText}>Others - Everything else</Text>
          </View>
        </View>

        <View style={styles.privacyNote}>
          <MaterialIcons name="shield" size={20} color="#34C759" />
          <Text style={styles.privacyText}>
            All data stays on your device. No server storage.
          </Text>
        </View>
      </View>

      <TouchableOpacity style={styles.button} onPress={handleGetStarted}>
        <Text style={styles.buttonText}>Get Started</Text>
        <MaterialIcons name="arrow-forward" size={24} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
    justifyContent: 'space-between',
    padding: 24,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#000000',
    marginTop: 24,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#8E8E93',
    textAlign: 'center',
    marginBottom: 32,
    paddingHorizontal: 16,
  },
  featureList: {
    width: '100%',
    marginBottom: 32,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  featureText: {
    fontSize: 16,
    color: '#000000',
    marginLeft: 16,
    fontWeight: '500',
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    padding: 16,
    borderRadius: 12,
    marginTop: 16,
  },
  privacyText: {
    fontSize: 14,
    color: '#2E7D32',
    marginLeft: 8,
    flex: 1,
    fontWeight: '500',
  },
  button: {
    backgroundColor: '#007AFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
    marginRight: 8,
  },
  loadingText: {
    fontSize: 18,
    color: '#007AFF',
    marginTop: 16,
  },
});
