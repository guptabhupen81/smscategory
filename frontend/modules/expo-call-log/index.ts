import { NativeModulesProxy, EventEmitter } from 'expo-modules-core';

const ExpoCallLogModule = NativeModulesProxy.ExpoCallLog;

export interface CallLogEntry {
  id: string;
  number: string;
  name: string | null;
  type: number;
  date: number;
  duration: number;
}

export async function getCallLogs(limit: number = -1): Promise<CallLogEntry[]> {
  if (!ExpoCallLogModule) {
    console.log('[ExpoCallLog] Native module not available');
    return [];
  }
  try {
    return await ExpoCallLogModule.getCallLogs(limit);
  } catch (error) {
    console.error('[ExpoCallLog] Error getting call logs:', error);
    return [];
  }
}

export async function hasPermission(): Promise<boolean> {
  if (!ExpoCallLogModule) {
    return false;
  }
  try {
    return await ExpoCallLogModule.hasPermission();
  } catch (error) {
    console.error('[ExpoCallLog] Error checking permission:', error);
    return false;
  }
}

export default {
  getCallLogs,
  hasPermission,
};
