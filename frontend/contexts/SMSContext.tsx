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

  // Mock SMS data for demo/testing
  const getMockSMSData = (): SMSMessage[] => {
    const now = Date.now();
    return [
      {
        id: '1',
        address: 'VM-HDFC',
        body: 'Your OTP for HDFC Bank transaction is 456789. Valid for 5 minutes. Do not share with anyone.',
        date: now - 1000 * 60 * 10, // 10 minutes ago
        category: 'otp',
        read: true,
        displayAddress: 'HDFC',
      },
      {
        id: '2',
        address: 'AX-PAYTM',
        body: 'Rs.500 debited from your Paytm wallet for payment to Amazon. Available balance: Rs.2,450.',
        date: now - 1000 * 60 * 60 * 2, // 2 hours ago
        category: 'transact',
        read: true,
        displayAddress: 'PAYTM',
      },
      {
        id: '3',
        address: 'FLIPKART',
        body: 'SALE ALERT! Flat 50% OFF on Electronics. Use code FLIP50. Shop now!',
        date: now - 1000 * 60 * 60 * 5, // 5 hours ago
        category: 'promo',
        read: true,
        displayAddress: 'FLIPKART',
      },
      {
        id: '4',
        address: '+919876543210',
        body: 'Hey! Are you free tomorrow for lunch?',
        date: now - 1000 * 60 * 60 * 8, // 8 hours ago
        category: 'personal',
        read: true,
        displayAddress: '+919876543210',
      },
      {
        id: '5',
        address: 'VK-AMAZON',
        body: 'Your Amazon order #402-8392047-1234567 has been shipped and will be delivered by tomorrow.',
        date: now - 1000 * 60 * 60 * 12, // 12 hours ago
        category: 'others',
        read: true,
        displayAddress: 'AMAZON',
      },
      {
        id: '6',
        address: 'AD-ICICI',
        body: 'Your ICICI Bank Account X1234 is credited with Rs.10,000 on 24-Jan-2026. Available balance: Rs.45,230.',
        date: now - 1000 * 60 * 60 * 20, // 20 hours ago
        category: 'transact',
        read: true,
        displayAddress: 'ICICI',
      },
      {
        id: '7',
        address: 'GOOGLE',
        body: 'Your verification code is 123456. Use this code to verify your account.',
        date: now - 1000 * 60 * 60 * 23, // 23 hours ago
        category: 'otp',
        read: true,
        displayAddress: 'GOOGLE',
      },
      {
        id: '8',
        address: 'ZOMATO',
        body: 'Get 60% OFF on your first 3 orders. Use code ZOMATO60. Limited time offer!',
        date: now - 1000 * 60 * 60 * 25, // 25 hours ago (expired OTP if it were one)
        category: 'promo',
        read: true,
        displayAddress: 'ZOMATO',
      },
      {
        id: '9',
        address: '+918765432109',
        body: 'Thanks for the help today! Really appreciate it.',
        date: now - 1000 * 60 * 60 * 30, // 30 hours ago
        category: 'personal',
        read: true,
        displayAddress: '+918765432109',
      },
      {
        id: '10',
        address: 'BK-NETFLIX',
        body: 'Your Netflix subscription payment of Rs.649 was successful. Valid until 24-Feb-2026.',
        date: now - 1000 * 60 * 60 * 48, // 2 days ago
        category: 'transact',
        read: true,
        displayAddress: 'NETFLIX',
      },
    ];
  };

  // Read SMS messages from device
  const readSMSFromDevice = async (): Promise<SMSMessage[]> => {
    // If SMS module is not available, return mock data
    if (!SmsAndroid) {
      console.log('Using mock SMS data for demo');
      return getMockSMSData();
    }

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
    // For web and platforms without SMS support, use mock data
    if (Platform.OS !== 'android' && !SmsAndroid) {
      try {
        setLoading(true);
        const mockMessages = getMockSMSData();
        setMessages(mockMessages);
      } finally {
        setLoading(false);
      }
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
      // For web or platforms without SMS support, use mock data
      if (Platform.OS !== 'android' || !SmsAndroid) {
        setHasPermission(true); // Set true to show demo mode
        await refreshMessages();
        return;
      }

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
