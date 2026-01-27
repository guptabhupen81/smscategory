import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { PermissionsAndroid, Platform, Alert, Linking } from 'react-native';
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
  selected?: boolean;
}

export interface Conversation {
  sender: string;
  category: string;
  messages: SMSMessage[];
  lastMessage: SMSMessage;
  lastDate: number;
  unreadCount: number;
}

interface LearnedPattern {
  sender: string;
  keywords: string[];
  toCategory: string;
  timestamp: number;
}

interface AutoDeleteSettings {
  [category: string]: number; // days until auto-delete
}

interface SMSContextType {
  messages: SMSMessage[];
  loading: boolean;
  refreshMessages: () => Promise<void>;
  moveMessage: (messageId: string, newCategory: string) => Promise<void>;
  deleteMessages: (messageIds: string[]) => Promise<void>;
  hasPermission: boolean;
  requestPermission: () => Promise<boolean>;
  permissionDenied: boolean;
  isFirstLaunch: boolean;
  setFirstLaunchComplete: () => Promise<void>;
  loadingProgress: { current: number; total: number };
  autoDeleteSettings: AutoDeleteSettings;
  setAutoDelete: (category: string, days: number) => Promise<void>;
  deletedMessagesCount: number;
  clearDeletedCount: () => void;
  replyToMessage: (address: string, message: string) => void;
  copyToClipboard: (text: string) => void;
  toggleMessageSelection: (messageId: string) => void;
  clearSelection: () => void;
  selectedMessages: string[];
}

const SMSContext = createContext<SMSContextType | undefined>(undefined);

const STORAGE_KEYS = {
  LEARNED_PATTERNS: 'learned_patterns',
  AUTO_DELETE: 'auto_delete_settings',
  FIRST_LAUNCH: 'first_launch_complete',
  LAST_CLEANUP_DATE: 'last_cleanup_date',
};

export function SMSProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<SMSMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasPermission, setHasPermission] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [learnedPatterns, setLearnedPatterns] = useState<LearnedPattern[]>([]);
  const [isFirstLaunch, setIsFirstLaunch] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState({ current: 0, total: 0 });
  const [autoDeleteSettings, setAutoDeleteSettings] = useState<AutoDeleteSettings>({});
  const [deletedMessagesCount, setDeletedMessagesCount] = useState(0);
  const [selectedMessages, setSelectedMessages] = useState<string[]>([]);

  // Load settings on mount
  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const [patterns, autoDelete, firstLaunch] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.LEARNED_PATTERNS),
        AsyncStorage.getItem(STORAGE_KEYS.AUTO_DELETE),
        AsyncStorage.getItem(STORAGE_KEYS.FIRST_LAUNCH),
      ]);

      if (patterns) setLearnedPatterns(JSON.parse(patterns));
      if (autoDelete) setAutoDeleteSettings(JSON.parse(autoDelete));
      setIsFirstLaunch(firstLaunch !== 'true');
    } catch (error) {
      console.error('Error loading settings:', error);
    }
  };

  const setFirstLaunchComplete = async () => {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.FIRST_LAUNCH, 'true');
      setIsFirstLaunch(false);
    } catch (error) {
      console.error('Error setting first launch:', error);
    }
  };

  const saveLearnedPattern = async (pattern: LearnedPattern) => {
    try {
      // Update existing pattern or add new
      const existingIndex = learnedPatterns.findIndex(p => p.sender === pattern.sender);
      let updatedPatterns: LearnedPattern[];
      
      if (existingIndex >= 0) {
        updatedPatterns = [...learnedPatterns];
        updatedPatterns[existingIndex] = pattern;
      } else {
        updatedPatterns = [...learnedPatterns, pattern];
      }
      
      await AsyncStorage.setItem(STORAGE_KEYS.LEARNED_PATTERNS, JSON.stringify(updatedPatterns));
      setLearnedPatterns(updatedPatterns);
    } catch (error) {
      console.error('Error saving learned pattern:', error);
    }
  };

  const setAutoDelete = async (category: string, days: number) => {
    try {
      const updated = { ...autoDeleteSettings, [category]: days };
      await AsyncStorage.setItem(STORAGE_KEYS.AUTO_DELETE, JSON.stringify(updated));
      setAutoDeleteSettings(updated);
      Alert.alert('Auto-Delete Set', `Messages in ${category.toUpperCase()} will be deleted after ${days} days.`);
    } catch (error) {
      console.error('Error setting auto-delete:', error);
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
    const learnedPattern = learnedPatterns.find(p => 
      p.sender === displayAddress || 
      p.keywords.some(kw => lowerBody.includes(kw.toLowerCase()))
    );
    if (learnedPattern) {
      return learnedPattern.toCategory;
    }

    // OTP keywords
    const otpKeywords = ['otp', 'verification', 'passcode', 'code is', 'verify', 'authentication', 'one time password', 'one-time', 'pin is'];
    if (otpKeywords.some(keyword => lowerBody.includes(keyword))) {
      return 'otp';
    }

    // Transaction keywords
    const transactKeywords = [
      'debited', 'credited', 'payment', 'balance', 'spent', 'received', 
      'paid', 'transaction', 'transfer', 'withdraw', 'deposit',
      '₹', '$', 'rs.', 'inr', 'usd', 'account', 'bank', 'upi'
    ];
    if (transactKeywords.some(keyword => lowerBody.includes(keyword))) {
      return 'transact';
    }

    // Promo keywords
    const promoKeywords = [
      'offer', 'sale', 'discount', 'buy', 'shop', 'deal', 'free',
      'coupon', 'limited time', 'hurry', 'exclusive', 'promotion',
      'off', 'cashback', 'reward', 'win', 'lucky'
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
      // For web demo, grant permission
      setHasPermission(true);
      return true;
    }

    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.READ_SMS,
        {
          title: 'SMS Permission Required',
          message: 'SMS SmartView needs access to read your SMS messages to organize and categorize them for you.',
          buttonPositive: 'Allow',
          buttonNegative: 'Deny',
        }
      );

      const hasPermissionResult = granted === PermissionsAndroid.RESULTS.GRANTED;
      setHasPermission(hasPermissionResult);
      setPermissionDenied(!hasPermissionResult);

      return hasPermissionResult;
    } catch (error) {
      console.error('Error requesting SMS permission:', error);
      setPermissionDenied(true);
      return false;
    }
  };

  // Check and perform auto-deletion
  const performAutoDelete = async (msgs: SMSMessage[]): Promise<SMSMessage[]> => {
    try {
      const lastCleanup = await AsyncStorage.getItem(STORAGE_KEYS.LAST_CLEANUP_DATE);
      const today = new Date().toDateString();
      
      if (lastCleanup === today) {
        return msgs; // Already cleaned today
      }

      const now = Date.now();
      let deletedCount = 0;
      const remainingMessages: SMSMessage[] = [];

      for (const msg of msgs) {
        const daysToDelete = autoDeleteSettings[msg.category];
        if (daysToDelete) {
          const ageInDays = (now - msg.date) / (1000 * 60 * 60 * 24);
          if (ageInDays > daysToDelete) {
            deletedCount++;
            continue; // Skip this message (delete it)
          }
        }
        remainingMessages.push(msg);
      }

      if (deletedCount > 0) {
        setDeletedMessagesCount(deletedCount);
      }

      await AsyncStorage.setItem(STORAGE_KEYS.LAST_CLEANUP_DATE, today);
      return remainingMessages;
    } catch (error) {
      console.error('Error performing auto-delete:', error);
      return msgs;
    }
  };

  const clearDeletedCount = () => setDeletedMessagesCount(0);

  // Generate demo data for web preview
  const getDemoMessages = (): SMSMessage[] => {
    const now = Date.now();
    return [
      { id: '1', address: 'VM-HDFC', body: 'Your OTP for HDFC Bank is 456789. Valid for 5 minutes. Do not share.', date: now - 1000 * 60 * 5, category: 'otp', read: true, displayAddress: 'HDFC' },
      { id: '2', address: 'VM-HDFC', body: 'Your OTP is 123456 for login. Expires in 10 mins.', date: now - 1000 * 60 * 60 * 2, category: 'otp', read: true, displayAddress: 'HDFC' },
      { id: '3', address: 'AX-PAYTM', body: 'Rs.500 debited from Paytm wallet for Amazon. Balance: Rs.2,450.', date: now - 1000 * 60 * 30, category: 'transact', read: true, displayAddress: 'PAYTM' },
      { id: '4', address: 'AD-ICICI', body: 'Your ICICI Account X1234 credited with Rs.25,000. Avl Bal: Rs.45,230.', date: now - 1000 * 60 * 60 * 3, category: 'transact', read: true, displayAddress: 'ICICI' },
      { id: '5', address: 'VK-AMAZON', body: 'Your order #402-8392047 shipped! Track: amzn.in/track', date: now - 1000 * 60 * 60 * 6, category: 'others', read: true, displayAddress: 'AMAZON' },
      { id: '6', address: 'VK-AMAZON', body: 'Your package delivered. Rate your experience!', date: now - 1000 * 60 * 60 * 24, category: 'others', read: true, displayAddress: 'AMAZON' },
      { id: '7', address: 'FLIPKART', body: 'MEGA SALE! Flat 60% OFF on Electronics. Use code FLIP60. Shop now!', date: now - 1000 * 60 * 60 * 8, category: 'promo', read: true, displayAddress: 'FLIPKART' },
      { id: '8', address: 'ZOMATO', body: 'Hungry? Get 50% OFF on first 3 orders. Code: ZOMATO50', date: now - 1000 * 60 * 60 * 12, category: 'promo', read: true, displayAddress: 'ZOMATO' },
      { id: '9', address: '+919876543210', body: 'Hey! Are you free for lunch tomorrow?', date: now - 1000 * 60 * 60 * 4, category: 'personal', read: true, displayAddress: '+919876543210' },
      { id: '10', address: '+919876543210', body: 'Thanks for the help today! Really appreciate it.', date: now - 1000 * 60 * 60 * 28, category: 'personal', read: true, displayAddress: '+919876543210' },
      { id: '11', address: '+918765432109', body: 'Meeting rescheduled to 3 PM. See you there!', date: now - 1000 * 60 * 60 * 5, category: 'personal', read: true, displayAddress: '+918765432109' },
      { id: '12', address: 'GOOGLE', body: 'G-234567 is your Google verification code.', date: now - 1000 * 60 * 15, category: 'otp', read: true, displayAddress: 'GOOGLE' },
      { id: '13', address: 'BK-NETFLIX', body: 'Netflix payment Rs.649 successful. Valid until 24-Feb-2026.', date: now - 1000 * 60 * 60 * 48, category: 'transact', read: true, displayAddress: 'NETFLIX' },
      { id: '14', address: 'SWIGGY', body: 'Flash Sale! 40% OFF on all orders above Rs.199. Order now!', date: now - 1000 * 60 * 60 * 18, category: 'promo', read: true, displayAddress: 'SWIGGY' },
    ];
  };

  // Read SMS messages from device
  const readSMSFromDevice = async (onProgress?: (current: number, total: number) => void): Promise<SMSMessage[]> => {
    // If SMS module is not available, return demo data for web preview
    if (!SmsAndroid) {
      console.log('SMS module not available - using demo data for preview');
      const demoMessages = getDemoMessages();
      // Simulate progress for demo
      for (let i = 0; i < demoMessages.length; i++) {
        if (onProgress) onProgress(i + 1, demoMessages.length);
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      return demoMessages;
    }

    return new Promise((resolve, reject) => {
      const filter = {
        box: 'inbox',
      };

      SmsAndroid.list(
        JSON.stringify(filter),
        (fail: any) => {
          console.error('Failed to read SMS:', fail);
          reject(fail);
        },
        (count: number, smsList: string) => {
          try {
            const smsArray = JSON.parse(smsList);
            const total = smsArray.length;
            const processedMessages: SMSMessage[] = [];

            for (let i = 0; i < smsArray.length; i++) {
              const sms = smsArray[i];
              const displayAddress = processSenderID(sms.address);
              const category = categorizeMessage(sms.address, sms.body);

              processedMessages.push({
                id: String(sms._id),
                address: sms.address,
                body: sms.body,
                date: parseInt(sms.date),
                category: category as any,
                read: sms.read === 1,
                displayAddress,
              });

              if (onProgress) {
                onProgress(i + 1, total);
              }
            }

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
    try {
      setLoading(true);
      
      // For web/demo, don't load any messages if no permission
      if (Platform.OS !== 'android' || !SmsAndroid) {
        // No demo data - user needs real device
        setMessages([]);
        setLoading(false);
        return;
      }

      const smsMessages = await readSMSFromDevice((current, total) => {
        setLoadingProgress({ current, total });
      });
      
      // Apply auto-delete
      const cleanedMessages = await performAutoDelete(smsMessages);
      setMessages(cleanedMessages);
    } catch (error) {
      console.error('Error refreshing messages:', error);
    } finally {
      setLoading(false);
    }
  };

  // Move message to different category and learn from it
  const moveMessage = async (messageId: string, newCategory: string) => {
    const message = messages.find(m => m.id === messageId);
    if (!message) return;

    // Update message category
    const updatedMessages = messages.map(m =>
      m.id === messageId ? { ...m, category: newCategory as any } : m
    );
    setMessages(updatedMessages);

    // Extract keywords from message body for learning
    const words = message.body.toLowerCase().split(/\s+/).filter(w => w.length > 3);
    const keywords = words.slice(0, 5); // Take first 5 significant words

    // Save learned pattern
    const pattern: LearnedPattern = {
      sender: message.displayAddress,
      keywords: keywords,
      toCategory: newCategory,
      timestamp: Date.now(),
    };
    await saveLearnedPattern(pattern);
  };

  // Delete messages
  const deleteMessages = async (messageIds: string[]) => {
    // Note: Actual device deletion requires WRITE_SMS permission and ContentResolver
    // For now, just remove from local state
    const updatedMessages = messages.filter(m => !messageIds.includes(m.id));
    setMessages(updatedMessages);
    setSelectedMessages([]);
    
    Alert.alert('Deleted', `${messageIds.length} message(s) removed.`);
  };

  // Reply to message
  const replyToMessage = (address: string, message: string) => {
    const smsUrl = Platform.OS === 'ios' 
      ? `sms:${address}&body=${encodeURIComponent(message)}`
      : `sms:${address}?body=${encodeURIComponent(message)}`;
    
    Linking.canOpenURL(smsUrl).then(supported => {
      if (supported) {
        Linking.openURL(smsUrl);
      } else {
        Alert.alert('Error', 'Unable to open SMS app');
      }
    });
  };

  // Copy to clipboard
  const copyToClipboard = async (text: string) => {
    try {
      const Clipboard = require('expo-clipboard');
      await Clipboard.setStringAsync(text);
      Alert.alert('Copied', 'Text copied to clipboard');
    } catch (error) {
      // Fallback for web
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(text);
        Alert.alert('Copied', 'Text copied to clipboard');
      }
    }
  };

  // Toggle message selection
  const toggleMessageSelection = (messageId: string) => {
    setSelectedMessages(prev => 
      prev.includes(messageId) 
        ? prev.filter(id => id !== messageId)
        : [...prev, messageId]
    );
  };

  const clearSelection = () => setSelectedMessages([]);

  // Initial permission check
  useEffect(() => {
    const checkInitialState = async () => {
      if (Platform.OS !== 'android' || !SmsAndroid) {
        // Web/demo mode - show onboarding
        setLoading(false);
        return;
      }

      try {
        const granted = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.READ_SMS
        );
        setHasPermission(granted);
        
        if (granted && !isFirstLaunch) {
          await refreshMessages();
        } else {
          setLoading(false);
        }
      } catch (error) {
        console.error('Error checking permission:', error);
        setLoading(false);
      }
    };

    checkInitialState();
  }, [isFirstLaunch]);

  return (
    <SMSContext.Provider
      value={{
        messages,
        loading,
        refreshMessages,
        moveMessage,
        deleteMessages,
        hasPermission,
        requestPermission,
        permissionDenied,
        isFirstLaunch,
        setFirstLaunchComplete,
        loadingProgress,
        autoDeleteSettings,
        setAutoDelete,
        deletedMessagesCount,
        clearDeletedCount,
        replyToMessage,
        copyToClipboard,
        toggleMessageSelection,
        clearSelection,
        selectedMessages,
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
