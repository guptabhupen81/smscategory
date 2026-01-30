import React, { createContext, useContext, useState, useEffect, ReactNode, useRef } from 'react';
import { PermissionsAndroid, Platform, Alert, AppState, AppStateStatus, NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Call Log Entry interface
export interface CallLogEntry {
  id: string;
  phoneNumber: string;
  displayName: string | null;
  duration: number; // in seconds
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

// Try to get CallLog native module
let CallLogModule: any = null;
try {
  // For Android, we'll use a native module approach
  // Since there's no direct expo module, we'll simulate with demo data for web
  // and use native module for Android
  CallLogModule = NativeModules.CallLog || null;
} catch (e) {
  console.log('CallLog native module not available');
}

export function CallLogProvider({ children }: { children: ReactNode }) {
  const [callLogs, setCallLogs] = useState<CallLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [spamNumbers, setSpamNumbers] = useState<string[]>([]);
  const [autoDeleteSettings, setAutoDeleteSettingsState] = useState<AutoDeleteSettings>({});
  const [deletedCount, setDeletedCount] = useState(0);
  const [selectedCallIds, setSelectedCallIds] = useState<string[]>([]);
  const [contacts, setContacts] = useState<Map<string, string>>(new Map());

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
    } catch (error) {
      console.error('Error loading call log settings:', error);
    }
  };

  // Request call log permission
  const requestPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') {
      // For web/iOS demo, grant permission
      setHasPermission(true);
      await loadDemoData();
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

  // Load demo data for web preview
  const loadDemoData = async () => {
    const now = Date.now();
    const demoData: CallLogEntry[] = [
      { id: '1', phoneNumber: '+1234567890', displayName: 'John Doe', duration: 125, timestamp: now - 3600000, type: 'incoming', isRead: true, cachedName: 'John Doe' },
      { id: '2', phoneNumber: '+1234567890', displayName: 'John Doe', duration: 45, timestamp: now - 7200000, type: 'outgoing', isRead: true, cachedName: 'John Doe' },
      { id: '3', phoneNumber: '+9876543210', displayName: null, duration: 0, timestamp: now - 1800000, type: 'missed', isRead: false, cachedName: null },
      { id: '4', phoneNumber: '+9876543210', displayName: null, duration: 0, timestamp: now - 5400000, type: 'missed', isRead: false, cachedName: null },
      { id: '5', phoneNumber: '+9876543210', displayName: null, duration: 0, timestamp: now - 9000000, type: 'missed', isRead: false, cachedName: null },
      { id: '6', phoneNumber: '+5555555555', displayName: 'Mom', duration: 300, timestamp: now - 86400000, type: 'incoming', isRead: true, cachedName: 'Mom' },
      { id: '7', phoneNumber: '+1112223333', displayName: null, duration: 0, timestamp: now - 172800000, type: 'rejected', isRead: true, cachedName: null },
      { id: '8', phoneNumber: '+4445556666', displayName: 'Work Office', duration: 60, timestamp: now - 259200000, type: 'outgoing', isRead: true, cachedName: 'Work Office' },
      { id: '9', phoneNumber: '+7778889999', displayName: null, duration: 5, timestamp: now - 345600000, type: 'incoming', isRead: true, cachedName: null },
      { id: '10', phoneNumber: '+7778889999', displayName: null, duration: 0, timestamp: now - 432000000, type: 'outgoing', isRead: true, cachedName: null },
    ];
    setCallLogs(demoData);
    setHasPermission(true);
  };

  // Refresh call logs from device
  const refreshCallLogs = async () => {
    setLoading(true);
    try {
      if (Platform.OS !== 'android' || !CallLogModule) {
        await loadDemoData();
        setLoading(false);
        return;
      }

      // Native call log reading would go here
      // For now, use demo data
      await loadDemoData();
    } catch (error) {
      console.error('Error refreshing call logs:', error);
    }
    setLoading(false);
  };

  // Determine category for a caller
  const getCategoryForCaller = (phoneNumber: string, displayName: string | null, callCount: number): 'contact' | 'spam' | 'other' => {
    // User-marked spam takes priority
    if (spamNumbers.includes(phoneNumber)) {
      return 'spam';
    }

    // Has contact name = Contact
    if (displayName) {
      return 'contact';
    }

    // 2+ calls from unknown number = Spam
    if (callCount >= 2 && !displayName) {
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
          category: 'other', // Will be updated below
        });
      }
    });

    // Update categories based on call count
    groups.forEach((group, key) => {
      group.category = getCategoryForCaller(group.phoneNumber, group.displayName, group.totalCalls);
    });

    return Array.from(groups.values()).sort((a, b) => b.lastCall.timestamp - a.lastCall.timestamp);
  }, [callLogs, spamNumbers]);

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

  // Mark number as spam
  const markAsSpam = async (phoneNumber: string) => {
    const newSpamNumbers = [...spamNumbers, phoneNumber];
    setSpamNumbers(newSpamNumbers);
    await AsyncStorage.setItem(STORAGE_KEYS.SPAM_NUMBERS, JSON.stringify(newSpamNumbers));
  };

  // Unmark spam
  const unmarkSpam = async (phoneNumber: string) => {
    const newSpamNumbers = spamNumbers.filter(n => n !== phoneNumber);
    setSpamNumbers(newSpamNumbers);
    await AsyncStorage.setItem(STORAGE_KEYS.SPAM_NUMBERS, JSON.stringify(newSpamNumbers));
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
    setCallLogs(prev => prev.filter(c => !ids.includes(c.id)));
    // Note: On real device, this would also delete from system call log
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
