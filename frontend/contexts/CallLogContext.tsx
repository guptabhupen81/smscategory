import React, { createContext, useContext, useState, useEffect, ReactNode, useRef } from 'react';
import { PermissionsAndroid, Platform, Alert, AppState, AppStateStatus, NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Contacts from 'expo-contacts';

// Custom call log module - will be available only in EAS builds with native linking
// Check if the native module exists
let ExpoCallLog: any = null;
try {
  // This will work only after EAS build with the native module linked
  if (NativeModules.ExpoCallLog) {
    ExpoCallLog = NativeModules.ExpoCallLog;
    console.log('[CallLog] Native ExpoCallLog module found');
  }
} catch (error) {
  console.log('[CallLog] ExpoCallLog module not available:', error);
}

// App Logger for debugging
const APP_LOG: string[] = [];
const MAX_LOG_ENTRIES = 500;

export const addLog = (message: string, data?: any) => {
  const timestamp = new Date().toISOString();
  const logEntry = data 
    ? `[${timestamp}] ${message}: ${JSON.stringify(data)}`
    : `[${timestamp}] ${message}`;
  
  console.log(logEntry);
  APP_LOG.push(logEntry);
  
  // Keep log size manageable
  if (APP_LOG.length > MAX_LOG_ENTRIES) {
    APP_LOG.shift();
  }
};

export const getAppLogs = (): string => {
  return APP_LOG.join('\n');
};

export const clearLogs = () => {
  APP_LOG.length = 0;
  addLog('Logs cleared');
};

// Check if running in Expo Go (limited native module support)
const isExpoGo = !NativeModules.ExpoUpdates;
addLog('Environment check', { isExpoGo, hasExpoCallLog: !!ExpoCallLog, hasNativeModules: !!NativeModules });

// Call Log Entry interface
export interface CallLogEntry {
  id: string;
  phoneNumber: string;
  displayName: string | null;
  duration: number;
  timestamp: number;
  type: 'incoming' | 'outgoing' | 'missed' | 'rejected' | 'blocked';
  isRead: boolean;
  cachedName: string | null;
  selected?: boolean;
}

// Grouped Call Log by caller
export interface CallerGroup {
  phoneNumber: string;
  displayName: string | null;
  calls: CallLogEntry[];
  lastCall: CallLogEntry;
  totalCalls: number;
  category: 'all' | 'contact' | 'spam' | 'other';
}

// Auto Delete Settings
interface AutoDeleteSettings {
  [category: string]: number;
}

// Storage Keys
const STORAGE_KEYS = {
  SPAM_NUMBERS: 'spam_numbers',
  AUTO_DELETE_SETTINGS: 'call_auto_delete_settings',
  LAST_CLEANUP_DATE: 'call_last_cleanup_date',
  CALL_LOGS_CACHE: 'call_logs_cache',
};

// Context Type
interface CallLogContextType {
  callLogs: CallLogEntry[];
  callerGroups: CallerGroup[];
  loading: boolean;
  hasPermission: boolean;
  permissionDenied: boolean;
  spamNumbers: string[];
  autoDeleteSettings: AutoDeleteSettings;
  deletedCount: number;
  selectedCallIds: string[];
  refreshCallLogs: () => Promise<void>;
  requestPermission: () => Promise<boolean>;
  markAsSpam: (phoneNumber: string) => Promise<void>;
  unmarkSpam: (phoneNumber: string) => Promise<void>;
  setAutoDelete: (category: string, days: number) => Promise<void>;
  deleteCallLogs: (ids: string[]) => Promise<void>;
  clearDeletedCount: () => void;
  getCallsByCategory: (category: string) => CallerGroup[];
  getCategoryCount: (category: string) => number;
}

const CallLogContext = createContext<CallLogContextType | null>(null);

export const useCallLog = () => {
  const context = useContext(CallLogContext);
  if (!context) {
    throw new Error('useCallLog must be used within a CallLogProvider');
  }
  return context;
};

export function CallLogProvider({ children }: { children: ReactNode }) {
  const [callLogs, setCallLogs] = useState<CallLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [spamNumbers, setSpamNumbers] = useState<string[]>([]);
  const [autoDeleteSettings, setAutoDeleteSettingsState] = useState<AutoDeleteSettings>({});
  const [deletedCount, setDeletedCount] = useState(0);
  const [selectedCallIds, setSelectedCallIds] = useState<string[]>([]);
  const [contacts, setContacts] = useState<Set<string>>(new Set());

  const appState = useRef(AppState.currentState);

  // Load settings on mount
  useEffect(() => {
    loadSettings();
  }, []);

  // Auto-refresh on app foreground
  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [hasPermission]);

  const handleAppStateChange = async (nextAppState: AppStateStatus) => {
    if (appState.current.match(/inactive|background/) && nextAppState === 'active' && hasPermission) {
      await checkAndRunAutoDelete();
      await refreshCallLogs();
    }
    appState.current = nextAppState;
  };

  const loadSettings = async () => {
    try {
      // Load spam numbers
      const savedSpam = await AsyncStorage.getItem(STORAGE_KEYS.SPAM_NUMBERS);
      if (savedSpam) {
        setSpamNumbers(JSON.parse(savedSpam));
      }

      // Load auto-delete settings
      const savedAutoDelete = await AsyncStorage.getItem(STORAGE_KEYS.AUTO_DELETE_SETTINGS);
      if (savedAutoDelete) {
        setAutoDeleteSettingsState(JSON.parse(savedAutoDelete));
      }

      // Load cached call logs
      const cachedLogs = await AsyncStorage.getItem(STORAGE_KEYS.CALL_LOGS_CACHE);
      if (cachedLogs) {
        setCallLogs(JSON.parse(cachedLogs));
      }
    } catch (error) {
      console.error('Error loading call log settings:', error);
    }
  };

  // Request call log permission
  const requestPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') {
      // For web - show empty state, no demo data
      setHasPermission(true);
      setCallLogs([]); // No demo data
      return true;
    }

    try {
      const granted = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,
        PermissionsAndroid.PERMISSIONS.READ_CONTACTS,
      ]);

      const callLogPermission = granted[PermissionsAndroid.PERMISSIONS.READ_CALL_LOG];
      const hasCallLogPermission = callLogPermission === PermissionsAndroid.RESULTS.GRANTED;

      setHasPermission(hasCallLogPermission);
      setPermissionDenied(!hasCallLogPermission);

      if (hasCallLogPermission) {
        await refreshCallLogs();
      }

      return hasCallLogPermission;
    } catch (error) {
      console.error('Error requesting call log permission:', error);
      setPermissionDenied(true);
      return false;
    }
  };

  // Refresh call logs from device - NO LIMIT on first install
  const refreshCallLogs = async () => {
    addLog('refreshCallLogs started');
    setLoading(true);
    try {
      if (Platform.OS !== 'android') {
        addLog('Not on Android, showing empty state');
        setCallLogs([]);
        setLoading(false);
        return;
      }

      // Check if our custom module is available
      if (!ExpoCallLog) {
        addLog('ExpoCallLog module not available');
        setCallLogs([]);
        setLoading(false);
        return;
      }

      // Load contacts first to check if a number is a contact
      try {
        addLog('Requesting contacts permission');
        const { status } = await Contacts.requestPermissionsAsync();
        addLog('Contacts permission status', { status });
        if (status === 'granted') {
          const { data } = await Contacts.getContactsAsync({
            fields: [Contacts.Fields.PhoneNumbers],
          });
          addLog('Contacts loaded', { count: data.length });
          const contactNumbers = new Set<string>();
          data.forEach(contact => {
            contact.phoneNumbers?.forEach(phone => {
              // Normalize phone number (remove spaces, dashes, country code)
              const normalized = phone.number?.replace(/[\s\-\(\)]/g, '').replace(/^\+\d{1,3}/, '');
              if (normalized) {
                contactNumbers.add(normalized);
                // Also add last 10 digits
                if (normalized.length >= 10) {
                  contactNumbers.add(normalized.slice(-10));
                }
              }
            });
          });
          setContacts(contactNumbers);
          addLog('Contact numbers processed', { count: contactNumbers.size });
        }
      } catch (e) {
        addLog('Could not load contacts', { error: String(e) });
      }

      // Read call logs using our custom module
      addLog('Reading call logs using ExpoCallLog module');
      let callLogData: any[] = [];
      
      try {
        callLogData = await ExpoCallLog.getCallLogs(-1); // -1 means no limit
        addLog('Call logs received', { count: callLogData?.length || 0 });
      } catch (err) {
        addLog('Error calling getCallLogs', { error: String(err) });
      }

      if (!callLogData || !Array.isArray(callLogData) || callLogData.length === 0) {
        addLog('No call log data received or empty array');
        
        // Try to load from cache
        try {
          const cachedLogs = await AsyncStorage.getItem(STORAGE_KEYS.CALL_LOGS_CACHE);
          if (cachedLogs) {
            const parsed = JSON.parse(cachedLogs);
            addLog('Loaded from cache', { count: parsed.length });
            setCallLogs(parsed);
          }
        } catch (e) {
          addLog('Cache load failed', { error: String(e) });
        }
        
        setLoading(false);
        return;
      }

      // Convert call log data to our format
      addLog('Processing call log data');
      const processedLogs: CallLogEntry[] = callLogData.map((call: any, index: number) => {
        // Determine call type from Android CallLog.Calls.TYPE values
        // 1 = INCOMING, 2 = OUTGOING, 3 = MISSED, 4 = VOICEMAIL, 5 = REJECTED, 6 = BLOCKED
        let callType: CallLogEntry['type'] = 'incoming';
        const typeNum = typeof call.type === 'number' ? call.type : parseInt(call.type);
        
        switch (typeNum) {
          case 1:
            callType = 'incoming';
            break;
          case 2:
            callType = 'outgoing';
            break;
          case 3:
            callType = 'missed';
            break;
          case 5:
            callType = 'rejected';
            break;
          case 6:
            callType = 'blocked';
            break;
          default:
            callType = 'incoming';
        }

        return {
          id: String(call.id || index),
          phoneNumber: call.number || 'Unknown',
          displayName: call.name || null,
          duration: parseInt(call.duration) || 0,
          timestamp: parseInt(call.date) || Date.now(),
          type: callType,
          isRead: true,
          cachedName: call.name || null,
        };
      });

      addLog('Processed logs count', { count: processedLogs.length });

      // Sort by timestamp (newest first)
      processedLogs.sort((a, b) => b.timestamp - a.timestamp);
      
      setCallLogs(processedLogs);
      addLog('Call logs state updated');
      
      // Cache the call logs
      await AsyncStorage.setItem(STORAGE_KEYS.CALL_LOGS_CACHE, JSON.stringify(processedLogs));
      addLog('Call logs cached');
      
    } catch (error) {
      addLog('Error refreshing call logs', { error: String(error) });
      // Load from cache if fresh fetch fails
      try {
        const cachedLogs = await AsyncStorage.getItem(STORAGE_KEYS.CALL_LOGS_CACHE);
        if (cachedLogs) {
          setCallLogs(JSON.parse(cachedLogs));
          addLog('Loaded from cache after error');
        }
      } catch (e) {
        console.error('Error loading cached logs:', e);
      }
    }
    setLoading(false);
  };

  // Helper to get date string (YYYY-MM-DD)
  const getDateString = (timestamp: number): string => {
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };

  // Check if a number should be auto-detected as spam
  // SPAM RULE: 2+ incoming calls from same number on same day, no outgoing, not in contacts
  const isAutoSpam = (phoneNumber: string, calls: CallLogEntry[]): boolean => {
    // Already marked as spam by user
    if (spamNumbers.includes(phoneNumber)) {
      return true;
    }

    // Has contact name = not spam
    const hasContact = calls.some(c => c.displayName || c.cachedName);
    if (hasContact) {
      return false;
    }

    // Check if in contacts set
    if (contacts.has(phoneNumber)) {
      return false;
    }

    // Group calls by date
    const callsByDate = new Map<string, { incoming: number; outgoing: number }>();
    
    calls.forEach(call => {
      const dateStr = getDateString(call.timestamp);
      if (!callsByDate.has(dateStr)) {
        callsByDate.set(dateStr, { incoming: 0, outgoing: 0 });
      }
      const dayStats = callsByDate.get(dateStr)!;
      
      if (call.type === 'incoming' || call.type === 'missed') {
        dayStats.incoming++;
      } else if (call.type === 'outgoing') {
        dayStats.outgoing++;
      }
    });

    // Check if any day has 2+ incoming with 0 outgoing
    for (const [_, stats] of callsByDate) {
      if (stats.incoming >= 2 && stats.outgoing === 0) {
        return true;
      }
    }

    return false;
  };

  // Determine category for a caller
  const getCategoryForCaller = (phoneNumber: string, displayName: string | null, calls: CallLogEntry[]): 'contact' | 'spam' | 'other' => {
    // User-marked spam takes highest priority
    if (spamNumbers.includes(phoneNumber)) {
      return 'spam';
    }

    // Has contact name = Contact
    if (displayName || contacts.has(phoneNumber)) {
      return 'contact';
    }

    // Check auto-spam detection
    if (isAutoSpam(phoneNumber, calls)) {
      return 'spam';
    }

    return 'other';
  };

  // Group call logs by caller
  const callerGroups: CallerGroup[] = React.useMemo(() => {
    const groups = new Map<string, CallerGroup>();

    callLogs.forEach(call => {
      const key = call.phoneNumber;
      if (groups.has(key)) {
        const group = groups.get(key)!;
        group.calls.push(call);
        group.totalCalls++;
        if (call.timestamp > group.lastCall.timestamp) {
          group.lastCall = call;
        }
      } else {
        groups.set(key, {
          phoneNumber: call.phoneNumber,
          displayName: call.displayName || call.cachedName,
          calls: [call],
          lastCall: call,
          totalCalls: 1,
          category: 'other',
        });
      }
    });

    // Update categories based on spam detection
    groups.forEach((group, key) => {
      group.category = getCategoryForCaller(group.phoneNumber, group.displayName, group.calls);
    });

    return Array.from(groups.values()).sort((a, b) => b.lastCall.timestamp - a.lastCall.timestamp);
  }, [callLogs, spamNumbers, contacts]);

  // Get calls by category
  const getCallsByCategory = (category: string): CallerGroup[] => {
    if (category === 'all') return callerGroups;
    return callerGroups.filter(g => g.category === category);
  };

  // Get count by category
  const getCategoryCount = (category: string): number => {
    if (category === 'all') return callLogs.length;
    return callerGroups
      .filter(g => g.category === category)
      .reduce((sum, g) => sum + g.totalCalls, 0);
  };

  // Mark number as spam - persists and affects all past/future calls
  const markAsSpam = async (phoneNumber: string) => {
    const newSpamNumbers = [...spamNumbers, phoneNumber];
    setSpamNumbers(newSpamNumbers);
    await AsyncStorage.setItem(STORAGE_KEYS.SPAM_NUMBERS, JSON.stringify(newSpamNumbers));
    // Refresh to update categorization
    await refreshCallLogs();
  };

  // Unmark spam (user long-press and select "Not Spam")
  const unmarkSpam = async (phoneNumber: string) => {
    const newSpamNumbers = spamNumbers.filter(n => n !== phoneNumber);
    setSpamNumbers(newSpamNumbers);
    await AsyncStorage.setItem(STORAGE_KEYS.SPAM_NUMBERS, JSON.stringify(newSpamNumbers));
    // Refresh to update categorization
    await refreshCallLogs();
  };

  // Set auto-delete for category
  const setAutoDelete = async (category: string, days: number) => {
    const newSettings = { ...autoDeleteSettings, [category]: days };
    if (days === 0) {
      delete newSettings[category];
    }
    setAutoDeleteSettingsState(newSettings);
    await AsyncStorage.setItem(STORAGE_KEYS.AUTO_DELETE_SETTINGS, JSON.stringify(newSettings));
  };

  // Check and run auto-delete (once per day)
  const checkAndRunAutoDelete = async () => {
    try {
      const lastCleanup = await AsyncStorage.getItem(STORAGE_KEYS.LAST_CLEANUP_DATE);
      const today = new Date().toDateString();

      if (lastCleanup === today) return;

      let totalDeleted = 0;
      const now = Date.now();

      for (const [category, days] of Object.entries(autoDeleteSettings)) {
        if (days <= 0) continue;
        const cutoffTime = now - days * 24 * 60 * 60 * 1000;
        
        const groupsToCheck = getCallsByCategory(category);
        const idsToDelete: string[] = [];

        groupsToCheck.forEach(group => {
          group.calls.forEach(call => {
            if (call.timestamp < cutoffTime) {
              idsToDelete.push(call.id);
            }
          });
        });

        if (idsToDelete.length > 0) {
          setCallLogs(prev => prev.filter(c => !idsToDelete.includes(c.id)));
          totalDeleted += idsToDelete.length;
        }
      }

      if (totalDeleted > 0) {
        setDeletedCount(totalDeleted);
      }

      await AsyncStorage.setItem(STORAGE_KEYS.LAST_CLEANUP_DATE, today);
    } catch (error) {
      console.error('Error running auto-delete:', error);
    }
  };

  // Delete call logs
  const deleteCallLogs = async (ids: string[]) => {
    const newLogs = callLogs.filter(c => !ids.includes(c.id));
    setCallLogs(newLogs);
    // Cache updated logs
    await AsyncStorage.setItem(STORAGE_KEYS.CALL_LOGS_CACHE, JSON.stringify(newLogs));
  };

  const clearDeletedCount = () => setDeletedCount(0);

  return (
    <CallLogContext.Provider
      value={{
        callLogs,
        callerGroups,
        loading,
        hasPermission,
        permissionDenied,
        spamNumbers,
        autoDeleteSettings,
        deletedCount,
        selectedCallIds,
        refreshCallLogs,
        requestPermission,
        markAsSpam,
        unmarkSpam,
        setAutoDelete,
        deleteCallLogs,
        clearDeletedCount,
        getCallsByCategory,
        getCategoryCount,
      }}
    >
      {children}
    </CallLogContext.Provider>
  );
}
