import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  PixelRatio,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { THEME, SHADOWS } from '../constants/theme';
import { useSMS } from '../contexts/SMSContext';

const fontScale = PixelRatio.getFontScale();

interface OnboardingScreenProps {
  onComplete: () => void;
}

export default function OnboardingScreen({ onComplete }: OnboardingScreenProps) {
  const { requestPermission, refreshMessages, loadingProgress, setFirstLaunchComplete } = useSMS();
  const [step, setStep] = useState<'welcome' | 'permission' | 'loading' | 'denied'>('welcome');
  const [isLoading, setIsLoading] = useState(false);

  const handleGetStarted = () => {
    setStep('permission');
  };

  const handleRequestPermission = async () => {
    setIsLoading(true);
    const granted = await requestPermission();
    
    if (granted) {
      setStep('loading');
      await refreshMessages();
      await setFirstLaunchComplete();
      onComplete();
    } else {
      setStep('denied');
    }
    setIsLoading(false);
  };

  const handleDeny = () => {
    setStep('denied');
  };

  if (step === 'welcome') {
    return (
      <View style={styles.container}>
        <View style={styles.iconContainer}>
          <MaterialIcons name="sms" size={80} color={THEME.primary} />
        </View>
        <Text style={styles.title}>SMS SmartView</Text>
        <Text style={styles.subtitle}>Organize your messages intelligently</Text>
        
        <View style={styles.featureList}>
          <FeatureItem icon="category" text="Auto-categorize OTP, Transactions, Promos" />
          <FeatureItem icon="forum" text="Group messages by sender" />
          <FeatureItem icon="auto-delete" text="Auto-delete old messages" />
          <FeatureItem icon="security" text="100% Local - No data leaves your device" />
        </View>

        <TouchableOpacity style={styles.primaryButton} onPress={handleGetStarted}>
          <Text style={styles.primaryButtonText}>Get Started</Text>
          <MaterialIcons name="arrow-forward" size={20} color={THEME.textOnPrimary} />
        </TouchableOpacity>
      </View>
    );
  }

  if (step === 'permission') {
    return (
      <View style={styles.container}>
        <View style={[styles.iconContainer, { backgroundColor: THEME.primaryLight + '20' }]}>
          <MaterialIcons name="lock-open" size={80} color={THEME.primary} />
        </View>
        <Text style={styles.title}>Permission Required</Text>
        <Text style={styles.description}>
          To organize your SMS messages, we need permission to read them.{"\n\n"}
          Your messages stay on your device and are never uploaded anywhere.
        </Text>

        {isLoading ? (
          <ActivityIndicator size="large" color={THEME.primary} style={styles.loader} />
        ) : (
          <View style={styles.buttonGroup}>
            <TouchableOpacity style={styles.primaryButton} onPress={handleRequestPermission}>
              <MaterialIcons name="check" size={20} color={THEME.textOnPrimary} />
              <Text style={styles.primaryButtonText}>Allow Access</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.secondaryButton} onPress={handleDeny}>
              <Text style={styles.secondaryButtonText}>Deny</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }

  if (step === 'loading') {
    const progress = loadingProgress.total > 0 
      ? Math.round((loadingProgress.current / loadingProgress.total) * 100)
      : 0;

    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={THEME.primary} />
        <Text style={styles.loadingTitle}>Reading Messages...</Text>
        <Text style={styles.loadingProgress}>
          {loadingProgress.current} of {loadingProgress.total} messages
        </Text>
        <View style={styles.progressBarContainer}>
          <View style={[styles.progressBar, { width: `${progress}%` }]} />
        </View>
        <Text style={styles.loadingHint}>Categorizing your messages...</Text>
      </View>
    );
  }

  if (step === 'denied') {
    return (
      <View style={styles.container}>
        <View style={[styles.iconContainer, { backgroundColor: THEME.error + '20' }]}>
          <MaterialIcons name="sms-failed" size={80} color={THEME.error} />
        </View>
        <Text style={styles.title}>Permission Denied</Text>
        <Text style={styles.description}>
          Unable to proceed without SMS permission.{"\n\n"}
          SMS SmartView requires access to your messages to organize them for you.
          Your data stays completely private on your device.
        </Text>
        <TouchableOpacity style={styles.primaryButton} onPress={handleRequestPermission}>
          <Text style={styles.primaryButtonText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return null;
}

function FeatureItem({ icon, text }: { icon: string; text: string }) {
  return (
    <View style={styles.featureItem}>
      <MaterialIcons name={icon as any} size={24} color={THEME.primary} />
      <Text style={styles.featureText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  iconContainer: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: THEME.primaryLight + '15',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 28 * fontScale,
    fontWeight: 'bold',
    color: THEME.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16 * fontScale,
    color: THEME.textSecondary,
    marginBottom: 32,
    textAlign: 'center',
  },
  description: {
    fontSize: 15 * fontScale,
    color: THEME.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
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
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: THEME.surface,
    borderRadius: 12,
    marginBottom: 8,
    ...SHADOWS.small,
  },
  featureText: {
    fontSize: 14 * fontScale,
    color: THEME.textPrimary,
    marginLeft: 12,
    flex: 1,
  },
  buttonGroup: {
    width: '100%',
    gap: 12,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: THEME.primary,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    width: '100%',
    gap: 8,
    ...SHADOWS.medium,
  },
  primaryButtonText: {
    fontSize: 16 * fontScale,
    fontWeight: '600',
    color: THEME.textOnPrimary,
  },
  secondaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    width: '100%',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  secondaryButtonText: {
    fontSize: 16 * fontScale,
    fontWeight: '600',
    color: THEME.textSecondary,
  },
  loader: {
    marginVertical: 32,
  },
  loadingTitle: {
    fontSize: 20 * fontScale,
    fontWeight: '600',
    color: THEME.textPrimary,
    marginTop: 24,
    marginBottom: 8,
  },
  loadingProgress: {
    fontSize: 14 * fontScale,
    color: THEME.textSecondary,
    marginBottom: 16,
  },
  progressBarContainer: {
    width: '80%',
    height: 8,
    backgroundColor: THEME.border,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 16,
  },
  progressBar: {
    height: '100%',
    backgroundColor: THEME.primary,
    borderRadius: 4,
  },
  loadingHint: {
    fontSize: 13 * fontScale,
    color: THEME.textLight,
  },
});
