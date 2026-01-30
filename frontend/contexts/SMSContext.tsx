import React, { createContext, useContext, useState, useEffect, ReactNode, useRef } from 'react';
import { PermissionsAndroid, Platform, Alert, Linking, AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Import SMS module - this package exports NativeModules.Sms
let SmsModule: any = null;
try {
  SmsModule = require('react-native-get-sms-android');
  console.log('SMS Module loaded:', SmsModule ? 'SUCCESS' : 'NULL');
} catch (error) {
  console.log('Failed to load SMS module:', error);
}

export interface SMSMessage {
  id: string;
  address: string;
  body: string;
  date: number;
  category: 'otp' | 'transact' | 'remind' | 'promo' | 'personal' | 'others';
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
  [category: string]: number;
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
  LEARNED_PATTERNS: 'sms_learned_patterns',
  AUTO_DELETE: 'sms_auto_delete_settings',
  FIRST_LAUNCH: 'sms_first_launch_complete',
  LAST_CLEANUP_DATE: 'sms_last_cleanup_date',
};

// Check if SMS module is available (only on Android with native module)
const isSmsModuleAvailable = (): boolean => {
  const available = Platform.OS === 'android' && SmsModule !== null && SmsModule !== undefined;
  console.log('SMS Module available check:', available, 'Platform:', Platform.OS, 'Module:', SmsModule);
  return available;
};

export function SMSProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<SMSMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasPermission, setHasPermission] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [learnedPatterns, setLearnedPatterns] = useState<LearnedPattern[]>([]);
  const [isFirstLaunch, setIsFirstLaunch] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState({ current: 0, total: 0 });
  const [autoDeleteSettings, setAutoDeleteSettingsState] = useState<AutoDeleteSettings>({});
  const [deletedMessagesCount, setDeletedMessagesCount] = useState(0);
  const [selectedMessages, setSelectedMessages] = useState<string[]>([]);
  
  const appState = useRef(AppState.currentState);
  const lastRefreshTime = useRef<number>(Date.now());

  // Load settings on mount
  useEffect(() => {
    loadSettings();
  }, []);

  // Auto-refresh when app comes to foreground
  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      subscription.remove();
    };
  }, [hasPermission]);

  const handleAppStateChange = async (nextAppState: AppStateStatus) => {
    // If app comes to foreground (active state) and has permission
    if (
      appState.current.match(/inactive|background/) && 
      nextAppState === 'active' &&
      hasPermission
    ) {
      const timeSinceLastRefresh = Date.now() - lastRefreshTime.current;
      // Auto-refresh if more than 30 seconds since last refresh
      if (timeSinceLastRefresh > 30000) {
        console.log('App came to foreground, auto-refreshing messages...');
        await refreshMessages();
      }
    }
    appState.current = nextAppState;
  };

  const loadSettings = async () => {
    try {
      const [patterns, autoDelete, firstLaunch] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.LEARNED_PATTERNS),
        AsyncStorage.getItem(STORAGE_KEYS.AUTO_DELETE),
        AsyncStorage.getItem(STORAGE_KEYS.FIRST_LAUNCH),
      ]);

      if (patterns) setLearnedPatterns(JSON.parse(patterns));
      if (autoDelete) setAutoDeleteSettingsState(JSON.parse(autoDelete));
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
      setAutoDeleteSettingsState(updated);
      Alert.alert('Auto-Delete Set', `Messages in ${category.toUpperCase()} will be deleted after ${days} days.`);
    } catch (error) {
      console.error('Error setting auto-delete:', error);
    }
  };

  // Process sender ID 
  // Pattern: XX-YYYYYY-Z (e.g., AD-SBICRD-S → SBICRD)
  // Rule: For pattern xx-xxxxxx-x, extract 6 characters starting from position 4 (after first hyphen)
  // Examples: AD-SBICRD-S → SBICRD, AX-SBICRD-S → SBICRD, VK-SBICRD-T → SBICRD
  //           AX-RBLCRD-S → RBLCRD, AX-TATACL-S → TATACL
  const processSenderID = (address: string): string => {
    if (!address) return 'Unknown';
    
    // Trim whitespace
    const trimmed = address.trim();
    
    // Pattern: XX-YYYYYY-Z where XX is 2 chars, YYYYYY is sender (6 chars), Z is single char suffix
    // Extract 6 characters from position 3 (0-indexed), which is position 4 (1-indexed)
    const fullPattern = /^[A-Z]{2}-([A-Z0-9]{6})-[A-Z]$/i;
    const match = trimmed.match(fullPattern);
    if (match) {
      return match[1].toUpperCase(); // Return the 6-character sender ID (e.g., SBICRD)
    }
    
    // Alternative: If format is xx-xxxxxx-x, use substring extraction
    // Pattern matches: 2 chars + hyphen + 6 chars + hyphen + 1 char = 11 total chars
    if (trimmed.length === 11 && trimmed[2] === '-' && trimmed[9] === '-') {
      return trimmed.substring(3, 9).toUpperCase();
    }
    
    // Also handle pattern without suffix: XX-YYYYYY (8 chars total)
    const shortPattern = /^[A-Z]{2}-([A-Z0-9]{4,})$/i;
    const shortMatch = trimmed.match(shortPattern);
    if (shortMatch) {
      return shortMatch[1].toUpperCase(); // Return sender part after prefix
    }
    
    // Handle pattern with just prefix: XX-YYYYYY (any length after hyphen)
    if (trimmed.length >= 4 && trimmed[2] === '-') {
      const parts = trimmed.split('-');
      if (parts.length >= 2 && parts[0].length === 2) {
        // Return the middle part (sender ID)
        if (parts.length === 3 && parts[1].length === 6) {
          return parts[1].toUpperCase();
        } else if (parts.length === 2) {
          return parts[1].toUpperCase();
        }
      }
    }
    
    // If it's a phone number (9+ digits), return as-is
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (digitsOnly.length >= 9) {
      return trimmed;
    }
    
    return trimmed;
  };

  // Get original sender name (for display in conversation detail)
  const getOriginalSender = (address: string): string => {
    return address || 'Unknown';
  };

  // Helper function to check if sender is a special number format (XX-XXXXXX-X or XX-XXXXXX)
  // Special senders are: short codes OR pattern XX-XXXXXX-X
  const isSpecialSender = (address: string): boolean => {
    if (!address) return false;
    const trimmed = address.trim();
    
    // Pattern: XX-XXXXXX-X (e.g., AD-SBICRD-S, VK-HDFCBK-S)
    const fullPattern = /^[A-Z]{2}-[A-Z0-9]+-[A-Z]$/i;
    if (fullPattern.test(trimmed)) return true;
    
    // Pattern: XX-XXXXXX (e.g., AD-SBICRD)
    const shortPattern = /^[A-Z]{2}-[A-Z0-9]+$/i;
    if (shortPattern.test(trimmed)) return true;
    
    // Short codes (alphanumeric sender IDs that are NOT phone numbers)
    // If it's not a phone number (less than 9 digits), it's a special sender
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (digitsOnly.length < 9 && trimmed.length > 0) {
      return true;
    }
    
    return false;
  };

  // Helper function to check if sender is a personal number (9+ digits)
  const isPersonalNumber = (address: string): boolean => {
    if (!address) return false;
    const digitsOnly = address.replace(/\D/g, '');
    return digitsOnly.length >= 9;
  };

  // Helper function to check if message contains numbers (for transaction detection)
  const hasNumbers = (text: string): boolean => {
    return /\d/.test(text);
  };

  // CATEGORIZE MESSAGE - USING ONLY USER'S PRESCRIBED FILTERS
  // Priority Order: Personal → OTP → Transact → Remind → Promo → Others
  // NO OTHER FILTERS ARE APPLIED
  const categorizeMessage = (address: string, body: string): string => {
    const lowerBody = (body || '').toLowerCase();

    // Check learned patterns first (user corrections take highest priority)
    const displayAddress = processSenderID(address);
    const learnedPattern = learnedPatterns.find(p => 
      p.sender === displayAddress || 
      p.keywords.some(kw => lowerBody.includes(kw.toLowerCase()))
    );
    if (learnedPattern) {
      return learnedPattern.toCategory;
    }

    // ============================================
    // RULE 1: PERSONAL
    // If sender is any number with length 9 or more digits
    // IRRESPECTIVE of content - categorize as Personal
    // ============================================
    if (isPersonalNumber(address)) {
      return 'personal';
    }

    // For OTP, Transact, Remind, Promo: sender must be special number (XX-XXXXXX-X or short codes)
    const specialSender = isSpecialSender(address);

    // ============================================
    // RULE 2: OTP
    // Keywords: "OTP", "One Time Password", "passcode", "password"
    // Sender must be special number or XX-XXXXXX-X format
    // ============================================
    if (specialSender) {
      const otpKeywords = ['otp', 'one time password', 'passcode', 'password'];
      for (const keyword of otpKeywords) {
        if (lowerBody.includes(keyword)) {
          return 'otp';
        }
      }
    }

    // ============================================
    // RULE 3: TRANSACT
    // Keywords: "paid", "received", "spent", "payment", "credited", "debited"
    // EXCLUDE if contains: "will be debited", "due"
    // Sender must be special number or XX-XXXXXX-X format
    // Message MUST contain numbers
    // ============================================
    if (specialSender && hasNumbers(body)) {
      // Exclusion check - skip if contains these phrases
      const transactExclusions = ['will be debited', 'due'];
      const hasExclusion = transactExclusions.some(excl => lowerBody.includes(excl));
      
      if (!hasExclusion) {
        const transactKeywords = ['paid', 'received', 'spent', 'payment', 'credited', 'debited'];
        for (const keyword of transactKeywords) {
          if (lowerBody.includes(keyword)) {
            return 'transact';
          }
        }
      }
    }

    // ============================================
    // RULE 4: REMIND (NEW - after Transact)
    // Keywords: "due"
    // Sender must be special number or XX-XXXXXX-X format
    // ============================================
    if (specialSender) {
      const remindKeywords = ['due'];
      for (const keyword of remindKeywords) {
        if (lowerBody.includes(keyword)) {
          return 'remind';
        }
      }
    }

    // ============================================
    // RULE 5: PROMO
    // Keywords: "Offer", "Available", "avail", "recommended", "eligible", "sale", "get"
    // Sender must be special number or XX-XXXXXX-X format
    // ============================================
    if (specialSender) {
      const promoKeywords = ['offer', 'available', 'avail', 'recommended', 'eligible', 'sale', 'get'];
      for (const keyword of promoKeywords) {
        if (lowerBody.includes(keyword)) {
          return 'promo';
        }
      }
    }

    // ============================================
    // RULE 6: OTHERS
    // Everything that doesn't match above rules
    // ============================================
    return 'others';
  };

  // Request SMS permission
  const requestPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') {
      console.log('SMS reading only available on Android');
      setHasPermission(false);
      setPermissionDenied(true);
      return false;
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

      console.log('SMS Permission result:', granted, 'Has permission:', hasPermissionResult);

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
        return msgs;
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
            continue;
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

  // Read SMS messages from device using react-native-get-sms-android
  // On first setup, read ALL messages
  const readSMSFromDevice = async (onProgress?: (current: number, total: number) => void): Promise<SMSMessage[]> => {
    console.log('readSMSFromDevice called, module available:', isSmsModuleAvailable());
    
    if (!isSmsModuleAvailable()) {
      console.log('SMS module not available on this platform');
      Alert.alert(
        'SMS Module Not Available',
        'SMS reading requires a native Android build. Please ensure you are running on a real Android device with the app properly built.'
      );
      return [];
    }

    return new Promise((resolve, reject) => {
      // Read ALL messages - set maxCount to maximum integer value
      // The library requires maxCount, so we set it to a very large number
      const filter = {
        box: 'inbox',
        maxCount: 999999, // Read ALL messages (max safe value)
      };

      console.log('Calling SmsModule.list with filter (reading ALL messages):', filter);

      try {
        SmsModule.list(
          JSON.stringify(filter),
          (fail: string) => {
            console.error('Failed to read SMS:', fail);
            Alert.alert('Error', 'Failed to read SMS messages: ' + fail);
            reject(new Error(fail));
          },
          (count: number, smsList: string) => {
            console.log('SMS read success, count:', count);
            try {
              const smsArray = JSON.parse(smsList);
              const total = smsArray.length;
              console.log('Parsed SMS array, length:', total);
              
              const processedMessages: SMSMessage[] = [];

              for (let i = 0; i < smsArray.length; i++) {
                const sms = smsArray[i];
                const address = sms.address || 'Unknown';
                const body = sms.body || '';
                const displayAddress = processSenderID(address);
                const category = categorizeMessage(address, body);

                processedMessages.push({
                  id: String(sms._id || i),
                  address: address,
                  body: body,
                  date: parseInt(sms.date) || Date.now(),
                  category: category as any,
                  read: sms.read === 1 || sms.read === '1',
                  displayAddress,
                });

                // Update progress every 100 messages for better performance
                if (onProgress && i % 100 === 0) {
                  onProgress(i + 1, total);
                }
              }

              if (onProgress) {
                onProgress(total, total);
              }

              console.log('Processed messages count:', processedMessages.length);
              resolve(processedMessages);
            } catch (parseError) {
              console.error('Error parsing SMS list:', parseError);
              reject(parseError);
            }
          }
        );
      } catch (error) {
        console.error('Error calling SmsAndroid.list:', error);
        reject(error);
      }
    });
  };

  // Refresh messages
  const refreshMessages = async () => {
    console.log('refreshMessages called');
    lastRefreshTime.current = Date.now();
    try {
      setLoading(true);
      
      // Check permission first
      if (Platform.OS === 'android') {
        const permissionGranted = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.READ_SMS
        );
        console.log('Permission check result:', permissionGranted);
        
        if (!permissionGranted) {
          console.log('SMS permission not granted');
          setHasPermission(false);
          setLoading(false);
          return;
        }
        setHasPermission(true);
      }

      const smsMessages = await readSMSFromDevice((current, total) => {
        setLoadingProgress({ current, total });
      });
      
      console.log('Read messages count:', smsMessages.length);
      
      // Apply auto-delete
      const cleanedMessages = await performAutoDelete(smsMessages);
      
      // Sort by date (newest first)
      cleanedMessages.sort((a, b) => b.date - a.date);
      
      setMessages(cleanedMessages);
    } catch (error) {
      console.error('Error refreshing messages:', error);
      Alert.alert('Error', 'Failed to load messages. Please try again.');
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
    const keywords = words.slice(0, 5);

    // Save learned pattern
    const pattern: LearnedPattern = {
      sender: message.displayAddress,
      keywords: keywords,
      toCategory: newCategory,
      timestamp: Date.now(),
    };
    await saveLearnedPattern(pattern);
    
    Alert.alert('Category Changed', `Message moved to ${newCategory.toUpperCase()}. App will learn from this.`);
  };

  // Delete messages
  const deleteMessages = async (messageIds: string[]) => {
    const updatedMessages = messages.filter(m => !messageIds.includes(m.id));
    setMessages(updatedMessages);
    setSelectedMessages([]);
    
    Alert.alert('Deleted', `${messageIds.length} message(s) removed from view.`);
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
      console.error('Clipboard error:', error);
      Alert.alert('Error', 'Failed to copy to clipboard');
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
      console.log('Checking initial state, Platform:', Platform.OS);
      
      if (Platform.OS !== 'android') {
        console.log('Not Android, skipping SMS check');
        setLoading(false);
        return;
      }

      try {
        const granted = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.READ_SMS
        );
        console.log('Initial permission check:', granted);
        setHasPermission(granted);
        
        if (granted && !isFirstLaunch) {
          console.log('Has permission and not first launch, loading messages');
          await refreshMessages();
        } else {
          console.log('Either no permission or first launch');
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
