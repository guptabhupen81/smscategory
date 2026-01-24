import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { PermissionsAndroid, Platform, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Try to import SMS module, will be undefined on web/without native module
let SmsAndroid: any;
try {
  SmsAndroid = require('react-native-sms-android');
} catch (e) {
  console.log('SMS module not available - using demo mode');
}

export interface SMSMessage {
  id: string;
  address: string;
  body: string;
  date: number;
  category: 'otp' | 'transact' | 'promo' | 'personal' | 'others';
  read: boolean;
  displayAddress: string;
}

interface LearnedPattern {
  sender: string;
  fromCategory: string;
  toCategory: string;
  timestamp: number;
}

interface SMSContextType {
  messages: SMSMessage[];
  loading: boolean;
  refreshMessages: () => Promise<void>;
  moveMessage: (messageId: string, newCategory: string) => Promise<void>;
  hasPermission: boolean;
  requestPermission: () => Promise<boolean>;
}

const SMSContext = createContext<SMSContextType | undefined>(undefined);

export function SMSProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<SMSMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasPermission, setHasPermission] = useState(false);
  const [learnedPatterns, setLearnedPatterns] = useState<LearnedPattern[]>([]);

  // Load learned patterns from storage
  useEffect(() => {
    loadLearnedPatterns();
  }, []);

  const loadLearnedPatterns = async () => {
    try {
      const patterns = await AsyncStorage.getItem('learned_patterns');
      if (patterns) {
        setLearnedPatterns(JSON.parse(patterns));
      }
    } catch (error) {
      console.error('Error loading learned patterns:', error);
    }
  };

  const saveLearnedPattern = async (pattern: LearnedPattern) => {
    try {
      const updatedPatterns = [...learnedPatterns, pattern];
      await AsyncStorage.setItem('learned_patterns', JSON.stringify(updatedPatterns));
      setLearnedPatterns(updatedPatterns);
    } catch (error) {
      console.error('Error saving learned pattern:', error);
    }
  };

  // Process sender ID (remove first 3 chars if format XX-XXXXXX)
  const processSenderID = (address: string): string => {
    const pattern = /^[A-Z]{2}-[A-Z0-9]{6,}$/i;
    if (pattern.test(address)) {
      return address.substring(3);
    }
    return address;
  };

  // Categorize message based on keywords and patterns
  const categorizeMessage = (address: string, body: string): string => {
    const displayAddress = processSenderID(address);
    const lowerBody = body.toLowerCase();

    // Check learned patterns first
    const learnedPattern = learnedPatterns.find(p => p.sender === displayAddress);
    if (learnedPattern) {
      return learnedPattern.toCategory;
    }

    // OTP keywords
    const otpKeywords = ['otp', 'verification', 'passcode', 'code is', 'verify', 'authentication', 'one time password'];
    if (otpKeywords.some(keyword => lowerBody.includes(keyword))) {
      return 'otp';
    }

    // Transaction keywords
    const transactKeywords = [
      'debited', 'credited', 'payment', 'balance', 'spent', 'received', 
      'paid', 'transaction', 'transfer', 'withdraw', 'deposit',
      '₹', '$', 'rs.', 'inr', 'usd', 'account'
    ];
    if (transactKeywords.some(keyword => lowerBody.includes(keyword))) {
      return 'transact';
    }

    // Promo keywords
    const promoKeywords = [
      'offer', 'sale', 'discount', 'buy', 'shop', 'deal', 'free',
      'coupon', 'limited time', 'hurry', 'exclusive', 'promotion'
    ];
    if (promoKeywords.some(keyword => lowerBody.includes(keyword))) {
      return 'promo';
    }

    // Personal: 9+ digit phone numbers
    const digitsOnly = address.replace(/\D/g, '');
    if (digitsOnly.length >= 9 && /^\d+$/.test(digitsOnly)) {
      return 'personal';
    }

    return 'others';
  };

  // Request SMS permission
  const requestPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') {
      Alert.alert('Not Supported', 'SMS reading is only supported on Android');
      return false;
    }

    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.READ_SMS,
        {
          title: 'SMS Permission',
          message: 'This app needs access to read your SMS messages to organize them.',
          buttonPositive: 'Allow',
          buttonNegative: 'Deny',
        }
      );

      const hasPermission = granted === PermissionsAndroid.RESULTS.GRANTED;
      setHasPermission(hasPermission);

      if (hasPermission) {
        await refreshMessages();
      }

      return hasPermission;
    } catch (error) {
      console.error('Error requesting SMS permission:', error);
      return false;
    }
  };

  // Read SMS messages from device
  const readSMSFromDevice = async (): Promise<SMSMessage[]> => {
    return new Promise((resolve, reject) => {
      const filter = {
        box: 'inbox',
      };

      SmsAndroid.list(
        JSON.stringify(filter),
        (fail) => {
          console.error('Failed to read SMS:', fail);
          reject(fail);
        },
        (count, smsList) => {
          try {
            const smsArray = JSON.parse(smsList);
            const processedMessages: SMSMessage[] = smsArray.map((sms: any) => {
              const displayAddress = processSenderID(sms.address);
              const category = categorizeMessage(sms.address, sms.body);

              return {
                id: sms._id,
                address: sms.address,
                body: sms.body,
                date: parseInt(sms.date),
                category: category as any,
                read: sms.read === 1,
                displayAddress,
              };
            });

            resolve(processedMessages);
          } catch (error) {
            reject(error);
          }
        }
      );
    });
  };

  // Refresh messages
  const refreshMessages = async () => {
    if (Platform.OS !== 'android') {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const smsMessages = await readSMSFromDevice();
      setMessages(smsMessages);
    } catch (error) {
      console.error('Error refreshing messages:', error);
      Alert.alert('Error', 'Failed to read SMS messages. Please check permissions.');
    } finally {
      setLoading(false);
    }
  };

  // Move message to different category and learn from it
  const moveMessage = async (messageId: string, newCategory: string) => {
    const message = messages.find(m => m.id === messageId);
    if (!message) return;

    const oldCategory = message.category;

    // Update message category
    const updatedMessages = messages.map(m =>
      m.id === messageId ? { ...m, category: newCategory as any } : m
    );
    setMessages(updatedMessages);

    // Save learned pattern
    const pattern: LearnedPattern = {
      sender: message.displayAddress,
      fromCategory: oldCategory,
      toCategory: newCategory,
      timestamp: Date.now(),
    };
    await saveLearnedPattern(pattern);

    Alert.alert('Success', `Message moved to ${newCategory.toUpperCase()} category. Future messages from this sender will be categorized accordingly.`);
  };

  // Check permission on mount
  useEffect(() => {
    const checkPermission = async () => {
      if (Platform.OS === 'android') {
        try {
          const granted = await PermissionsAndroid.check(
            PermissionsAndroid.PERMISSIONS.READ_SMS
          );
          setHasPermission(granted);
          if (granted) {
            await refreshMessages();
          } else {
            setLoading(false);
          }
        } catch (error) {
          console.error('Error checking SMS permission:', error);
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    };

    checkPermission();
  }, []);

  return (
    <SMSContext.Provider
      value={{
        messages,
        loading,
        refreshMessages,
        moveMessage,
        hasPermission,
        requestPermission,
      }}
    >
      {children}
    </SMSContext.Provider>
  );
}

export function useSMS() {
  const context = useContext(SMSContext);
  if (context === undefined) {
    throw new Error('useSMS must be used within a SMSProvider');
  }
  return context;
}
