import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
  PixelRatio,
  Dimensions,
  ScrollView,
  BackHandler,
  ActivityIndicator,
  Animated,
  Share,
} from 'react-native';
import { GestureHandlerRootView, PanGestureHandler, State } from 'react-native-gesture-handler';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallLog, CallerGroup, CallLogEntry, getAppLogs, addLog } from '../contexts/CallLogContext';
import { THEME, SHADOWS } from '../constants/theme';
import * as Clipboard from 'expo-clipboard';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const fontScale = PixelRatio.getFontScale();
const TAB_WIDTH = 85;
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;

const CALL_CATEGORIES = [
  { key: 'all', label: 'All', icon: 'phone' },
  { key: 'contact', label: 'Contact', icon: 'person' },
  { key: 'spam', label: 'Spam', icon: 'block' },
  { key: 'other', label: 'Other', icon: 'phone-missed' },
];

interface CallLogScreenProps {
  onBack: () => void;
}

export default function CallLogScreen({ onBack }: CallLogScreenProps) {
  const {
    callerGroups,
    loading,
    hasPermission,
    permissionDenied,
    autoDeleteSettings,
    deletedCount,
    refreshCallLogs,
    requestPermission,
    markAsSpam,
    unmarkSpam,
    setAutoDelete,
    deleteCallLogs,
    clearDeletedCount,
    getCallsByCategory,
    getCategoryCount,
  } = useCallLog();

  const [currentCategoryIndex, setCurrentCategoryIndex] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCaller, setSelectedCaller] = useState<CallerGroup | null>(null);
  const [showAutoDeleteModal, setShowAutoDeleteModal] = useState(false);
  const [autoDeleteCategory, setAutoDeleteCategory] = useState('');
  const [autoDeleteDays, setAutoDeleteDays] = useState('');
  const [selectedCallIds, setSelectedCallIds] = useState<string[]>([]);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [permissionRequested, setPermissionRequested] = useState(false);
  const [showDebugLogs, setShowDebugLogs] = useState(false);

  const tabScrollRef = useRef<ScrollView>(null);
  const flatListRef = useRef<FlatList>(null);
  
  // Swipe animation
  const translateX = useRef(new Animated.Value(0)).current;
  const currentIndexRef = useRef(currentCategoryIndex);

  useEffect(() => {
    currentIndexRef.current = currentCategoryIndex;
  }, [currentCategoryIndex]);

  // Copy logs to clipboard
  const copyLogsToClipboard = async () => {
    const logs = getAppLogs();
    await Clipboard.setStringAsync(logs);
    Alert.alert('Logs Copied', 'Debug logs have been copied to clipboard. You can paste them to share.');
  };

  // Share logs
  const shareLogs = async () => {
    const logs = getAppLogs();
    try {
      await Share.share({
        message: logs,
        title: 'SMS SmartView Debug Logs',
      });
    } catch (error) {
      addLog('Error sharing logs', { error: String(error) });
    }
  };

  // Handle swipe gesture
  const onGestureEvent = Animated.event(
    [{ nativeEvent: { translationX: translateX } }],
    { useNativeDriver: true }
  );

  const onHandlerStateChange = (event: any) => {
    if (event.nativeEvent.state === State.END) {
      const { translationX: tx, velocityX } = event.nativeEvent;
      const currentIdx = currentIndexRef.current;
      
      const shouldSwipeLeft = (tx < -SWIPE_THRESHOLD || velocityX < -500) && currentIdx < CALL_CATEGORIES.length - 1;
      const shouldSwipeRight = (tx > SWIPE_THRESHOLD || velocityX > 500) && currentIdx > 0;
      
      if (shouldSwipeLeft) {
        Animated.timing(translateX, {
          toValue: -SCREEN_WIDTH,
          duration: 200,
          useNativeDriver: true,
        }).start(() => {
          setCurrentCategoryIndex(currentIdx + 1);
          translateX.setValue(SCREEN_WIDTH);
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            tension: 100,
            friction: 15,
          }).start();
        });
      } else if (shouldSwipeRight) {
        Animated.timing(translateX, {
          toValue: SCREEN_WIDTH,
          duration: 200,
          useNativeDriver: true,
        }).start(() => {
          setCurrentCategoryIndex(currentIdx - 1);
          translateX.setValue(-SCREEN_WIDTH);
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            tension: 100,
            friction: 15,
          }).start();
        });
      } else {
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          tension: 100,
          friction: 15,
        }).start();
      }
    }
  };

  // Request permission on mount
  useEffect(() => {
    if (!hasPermission && !permissionDenied && !permissionRequested) {
      setPermissionRequested(true);
      requestPermission();
    }
  }, [hasPermission, permissionDenied, permissionRequested]);

  // Back handler
  useEffect(() => {
    const backAction = () => {
      if (isSelectionMode) {
        setIsSelectionMode(false);
        setSelectedCallIds([]);
        return true;
      }
      if (selectedCaller) {
        setSelectedCaller(null);
        setSelectedCallIds([]);
        setIsSelectionMode(false);
        return true;
      }
      onBack();
      return true;
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [selectedCaller, isSelectionMode, onBack]);

  // Scroll to active tab
  useEffect(() => {
    if (tabScrollRef.current && currentCategoryIndex >= 0) {
      const tabOffset = currentCategoryIndex * TAB_WIDTH;
      const centerOffset = (SCREEN_WIDTH - TAB_WIDTH) / 2;
      const scrollPosition = Math.max(0, tabOffset - centerOffset + 40);
      setTimeout(() => {
        tabScrollRef.current?.scrollTo({ x: scrollPosition, animated: true });
      }, 100);
    }
  }, [currentCategoryIndex]);

  const currentCategory = CALL_CATEGORIES[currentCategoryIndex]?.key || 'all';
  const filteredGroups = getCallsByCategory(currentCategory);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshCallLogs();
    setRefreshing(false);
  }, [refreshCallLogs]);

  const handleCategoryChange = useCallback((index: number) => {
    if (index >= 0 && index < CALL_CATEGORIES.length) {
      setCurrentCategoryIndex(index);
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    }
  }, []);

  const handleCategoryLongPress = (categoryKey: string) => {
    setAutoDeleteCategory(categoryKey);
    setAutoDeleteDays(autoDeleteSettings[categoryKey]?.toString() || '');
    setShowAutoDeleteModal(true);
  };

  const handleSaveAutoDelete = async () => {
    const days = parseInt(autoDeleteDays);
    if (isNaN(days) || days < 0) {
      Alert.alert('Invalid Input', 'Please enter a valid number of days (0 to disable)');
      return;
    }
    await setAutoDelete(autoDeleteCategory, days);
    setShowAutoDeleteModal(false);
    Alert.alert(
      'Auto-Delete Set',
      days === 0
        ? `Auto-delete disabled for ${autoDeleteCategory.toUpperCase()}`
        : `Call logs in ${autoDeleteCategory.toUpperCase()} will be deleted after ${days} days`
    );
  };

  const formatDuration = (seconds: number): string => {
    if (seconds === 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatDate = (timestamp: number): string => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / 86400000);
    
    if (diffDays === 0) {
      return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return date.toLocaleDateString('en-US', { weekday: 'short' });
    } else {
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
  };

  const formatFullDateTime = (timestamp: number): string => {
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getCallTypeIcon = (type: string): string => {
    switch (type) {
      case 'incoming': return 'call-received';
      case 'outgoing': return 'call-made';
      case 'missed': return 'call-missed';
      case 'rejected': return 'call-end';
      case 'blocked': return 'block';
      default: return 'phone';
    }
  };

  const getCallTypeColor = (call: CallLogEntry): string => {
    if (call.type === 'missed') return THEME.error;
    if (call.type === 'rejected') return THEME.error;
    if (call.type === 'outgoing' && call.duration === 0) return THEME.error;
    return THEME.textSecondary;
  };

  const toggleCallSelection = (callId: string) => {
    setSelectedCallIds(prev => {
      if (prev.includes(callId)) {
        const newSelection = prev.filter(id => id !== callId);
        if (newSelection.length === 0) setIsSelectionMode(false);
        return newSelection;
      }
      return [...prev, callId];
    });
  };

  const handleCallLongPress = (callId: string) => {
    setIsSelectionMode(true);
    setSelectedCallIds([callId]);
  };

  const handleCallerLongPress = (caller: CallerGroup) => {
    const isSpam = caller.category === 'spam';
    Alert.alert(
      isSpam ? 'Remove from Spam?' : 'Mark as Spam?',
      isSpam
        ? `Remove ${caller.displayName || caller.phoneNumber} from spam list?`
        : `Mark ${caller.displayName || caller.phoneNumber} as spam?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isSpam ? 'Not Spam' : 'Mark Spam',
          style: isSpam ? 'default' : 'destructive',
          onPress: async () => {
            if (isSpam) {
              await unmarkSpam(caller.phoneNumber);
            } else {
              await markAsSpam(caller.phoneNumber);
            }
          },
        },
      ]
    );
  };

  const handleDeleteSelected = () => {
    if (selectedCallIds.length === 0) return;
    Alert.alert(
      'Delete Call Logs',
      `Delete ${selectedCallIds.length} selected call log(s)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteCallLogs(selectedCallIds);
            setSelectedCallIds([]);
            setIsSelectionMode(false);
          },
        },
      ]
    );
  };

  // Show deleted count notification
  if (deletedCount > 0) {
    Alert.alert(
      'Auto-Delete Complete',
      `${deletedCount} old call log(s) were deleted.`,
      [{ text: 'OK', onPress: clearDeletedCount }]
    );
  }

  // Permission denied view
  if (permissionDenied) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={styles.backButton}>
            <MaterialIcons name="arrow-back" size={24} color={THEME.textOnPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Call Log Management</Text>
        </View>
        <View style={styles.permissionContainer}>
          <MaterialIcons name="phone-disabled" size={80} color={THEME.textLight} />
          <Text style={styles.permissionTitle}>Permission Required</Text>
          <Text style={styles.permissionText}>
            Please grant call log permission to use this feature.
          </Text>
          <TouchableOpacity style={styles.permissionButton} onPress={requestPermission}>
            <Text style={styles.permissionButtonText}>Grant Permission</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Loading view
  if (loading && callerGroups.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={styles.backButton}>
            <MaterialIcons name="arrow-back" size={24} color={THEME.textOnPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Call Log Management</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={THEME.primary} />
          <Text style={styles.loadingText}>Loading call logs...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Caller detail view
  if (selectedCaller) {
    const isSpam = selectedCaller.category === 'spam';

    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => {
            setSelectedCaller(null);
            setSelectedCallIds([]);
            setIsSelectionMode(false);
          }} style={styles.backButton}>
            <MaterialIcons name="arrow-back" size={24} color={THEME.textOnPrimary} />
          </TouchableOpacity>
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {selectedCaller.displayName || selectedCaller.phoneNumber}
            </Text>
            {selectedCaller.displayName && (
              <Text style={styles.headerSubtitle}>{selectedCaller.phoneNumber}</Text>
            )}
          </View>

          {isSelectionMode ? (
            <>
              <TouchableOpacity onPress={handleDeleteSelected} style={styles.headerButton}>
                <MaterialIcons name="delete" size={24} color={THEME.textOnPrimary} />
              </TouchableOpacity>
              <Text style={styles.selectionCount}>{selectedCallIds.length}</Text>
            </>
          ) : (
            <>
              <TouchableOpacity
                onPress={() => handleCallerLongPress(selectedCaller)}
                style={styles.headerButton}
              >
                <MaterialIcons
                  name={isSpam ? 'remove-circle' : 'block'}
                  size={24}
                  color={THEME.textOnPrimary}
                />
              </TouchableOpacity>
              <TouchableOpacity onPress={onRefresh} style={styles.headerButton}>
                <MaterialIcons name="refresh" size={24} color={THEME.textOnPrimary} />
              </TouchableOpacity>
            </>
          )}
        </View>

        <FlatList
          data={selectedCaller.calls.sort((a, b) => b.timestamp - a.timestamp)}
          renderItem={({ item }) => {
            const isSelected = selectedCallIds.includes(item.id);
            const callColor = getCallTypeColor(item);

            return (
              <TouchableOpacity
                style={[styles.callDetailItem, isSelected && styles.selectedItem]}
                onPress={() => {
                  if (isSelectionMode) {
                    toggleCallSelection(item.id);
                  }
                }}
                onLongPress={() => handleCallLongPress(item.id)}
                activeOpacity={0.7}
              >
                {isSelectionMode && (
                  <View style={styles.checkbox}>
                    <MaterialIcons
                      name={isSelected ? 'check-box' : 'check-box-outline-blank'}
                      size={24}
                      color={isSelected ? THEME.primary : THEME.textLight}
                    />
                  </View>
                )}
                <View style={[styles.callTypeIcon, { backgroundColor: callColor + '20' }]}>
                  <MaterialIcons
                    name={getCallTypeIcon(item.type) as any}
                    size={20}
                    color={callColor}
                  />
                </View>
                <View style={styles.callDetailContent}>
                  <View style={styles.callDetailRow}>
                    <Text style={[styles.callType, { color: callColor }]}>
                      {item.type.charAt(0).toUpperCase() + item.type.slice(1)}
                      {item.type === 'outgoing' && item.duration === 0 && ' (Not answered)'}
                    </Text>
                    <Text style={styles.callDateTime}>{formatFullDateTime(item.timestamp)}</Text>
                  </View>
                  <Text style={styles.callDuration}>
                    Duration: {formatDuration(item.duration)}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.callDetailList}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[THEME.primary]} />
          }
        />
      </SafeAreaView>
    );
  }

  // Main call log view with swipe
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <MaterialIcons name="arrow-back" size={24} color={THEME.textOnPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Call Log Management</Text>
        {isSelectionMode ? (
          <>
            <TouchableOpacity onPress={handleDeleteSelected} style={styles.headerButton}>
              <MaterialIcons name="delete" size={24} color={THEME.textOnPrimary} />
            </TouchableOpacity>
            <Text style={styles.selectionCount}>{selectedCallIds.length}</Text>
          </>
        ) : (
          <>
            <TouchableOpacity onPress={() => setShowDebugLogs(true)} style={styles.headerButton}>
              <MaterialIcons name="bug-report" size={24} color={THEME.textOnPrimary} />
            </TouchableOpacity>
            <TouchableOpacity onPress={onRefresh} style={styles.headerButton}>
              <MaterialIcons name="refresh" size={24} color={THEME.textOnPrimary} />
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* Debug Logs Modal */}
      <Modal
        visible={showDebugLogs}
        animationType="slide"
        onRequestClose={() => setShowDebugLogs(false)}
      >
        <SafeAreaView style={styles.debugContainer}>
          <View style={styles.debugHeader}>
            <TouchableOpacity onPress={() => setShowDebugLogs(false)} style={styles.debugCloseBtn}>
              <MaterialIcons name="close" size={24} color={THEME.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.debugTitle}>Debug Logs</Text>
            <View style={styles.debugActions}>
              <TouchableOpacity onPress={copyLogsToClipboard} style={styles.debugActionBtn}>
                <MaterialIcons name="content-copy" size={20} color={THEME.primary} />
              </TouchableOpacity>
              <TouchableOpacity onPress={shareLogs} style={styles.debugActionBtn}>
                <MaterialIcons name="share" size={20} color={THEME.primary} />
              </TouchableOpacity>
            </View>
          </View>
          <ScrollView style={styles.debugLogScroll}>
            <Text style={styles.debugLogText}>{getAppLogs() || 'No logs yet'}</Text>
          </ScrollView>
          <Text style={styles.debugNote}>
            Tap Copy or Share to send logs for debugging.{'\n'}
            Log file path: In-memory (use Copy/Share)
          </Text>
        </SafeAreaView>
      </Modal>

      {/* Category Tabs */}
      <View style={styles.tabContainer}>
        <ScrollView
          ref={tabScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabScrollContent}
          bounces={false}
        >
          {CALL_CATEGORIES.map((cat, index) => (
            <TouchableOpacity
              key={cat.key}
              style={[styles.tab, currentCategoryIndex === index && styles.tabActive]}
              onPress={() => handleCategoryChange(index)}
              onLongPress={() => handleCategoryLongPress(cat.key)}
              delayLongPress={500}
            >
              <MaterialIcons
                name={cat.icon as any}
                size={16}
                color={currentCategoryIndex === index ? THEME.textOnPrimary : THEME.primary}
              />
              <Text style={[styles.tabText, currentCategoryIndex === index && styles.tabTextActive]}>
                {cat.label}
              </Text>
              <Text style={[styles.tabCount, currentCategoryIndex === index && styles.tabCountActive]}>
                {getCategoryCount(cat.key)}
              </Text>
              {autoDeleteSettings[cat.key] && autoDeleteSettings[cat.key] > 0 && (
                <View style={styles.autoDeleteBadge}>
                  <Text style={styles.autoDeleteBadgeText}>{autoDeleteSettings[cat.key]}d</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
        
        {/* Nav arrows */}
        <View style={styles.navArrows}>
          {currentCategoryIndex > 0 && (
            <TouchableOpacity style={styles.navArrowLeft} onPress={() => handleCategoryChange(currentCategoryIndex - 1)}>
              <MaterialIcons name="chevron-left" size={24} color={THEME.primary} />
            </TouchableOpacity>
          )}
          {currentCategoryIndex < CALL_CATEGORIES.length - 1 && (
            <TouchableOpacity style={styles.navArrowRight} onPress={() => handleCategoryChange(currentCategoryIndex + 1)}>
              <MaterialIcons name="chevron-right" size={24} color={THEME.primary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Caller Groups List with Swipe */}
      <GestureHandlerRootView style={styles.gestureContainer}>
        <PanGestureHandler
          onGestureEvent={onGestureEvent}
          onHandlerStateChange={onHandlerStateChange}
          activeOffsetX={[-20, 20]}
          failOffsetY={[-10, 10]}
        >
          <Animated.View style={[styles.animatedContainer, { transform: [{ translateX }] }]}>
            <FlatList
              ref={flatListRef}
              data={filteredGroups}
              renderItem={({ item }) => {
                const isSpam = item.category === 'spam';

                return (
                  <TouchableOpacity
                    style={styles.callerItem}
                    onPress={() => setSelectedCaller(item)}
                    onLongPress={() => handleCallerLongPress(item)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.callerAvatar, isSpam && styles.spamAvatar]}>
                      <MaterialIcons
                        name={item.displayName ? 'person' : (isSpam ? 'block' : 'phone')}
                        size={24}
                        color={isSpam ? THEME.error : THEME.textOnPrimary}
                      />
                    </View>
                    <View style={styles.callerContent}>
                      <View style={styles.callerHeader}>
                        <Text style={[styles.callerName, isSpam && styles.spamText]} numberOfLines={1}>
                          {item.displayName || item.phoneNumber}
                          {isSpam && ' (Spam)'}
                        </Text>
                        <Text style={styles.callerDate}>{formatDate(item.lastCall.timestamp)}</Text>
                      </View>
                      <View style={styles.callerInfo}>
                        <View style={styles.callTypeIndicator}>
                          <MaterialIcons
                            name={getCallTypeIcon(item.lastCall.type) as any}
                            size={14}
                            color={getCallTypeColor(item.lastCall)}
                          />
                          <Text style={[styles.callInfoText, { color: getCallTypeColor(item.lastCall) }]}>
                            {item.lastCall.type === 'incoming' ? 'Incoming' :
                             item.lastCall.type === 'outgoing' ? 'Outgoing' :
                             item.lastCall.type === 'missed' ? 'Missed' :
                             item.lastCall.type === 'rejected' ? 'Declined' : 'Blocked'}
                            {item.lastCall.duration > 0 && ` • ${formatDuration(item.lastCall.duration)}`}
                          </Text>
                        </View>
                        {item.totalCalls > 1 && (
                          <View style={styles.callCountBadge}>
                            <Text style={styles.callCountText}>{item.totalCalls}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              }}
              keyExtractor={item => `${currentCategory}-${item.phoneNumber}`}
              contentContainerStyle={filteredGroups.length === 0 ? styles.emptyListContent : styles.listContent}
              showsVerticalScrollIndicator={true}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[THEME.primary]} />
              }
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <MaterialIcons name="phone-missed" size={64} color={THEME.textLight} />
                  <Text style={styles.emptyText}>No call logs</Text>
                  <Text style={styles.emptySubText}>
                    {currentCategory === 'spam' 
                      ? 'No spam calls detected' 
                      : `No ${CALL_CATEGORIES[currentCategoryIndex]?.label.toLowerCase() || ''} call logs`}
                  </Text>
                </View>
              }
            />
          </Animated.View>
        </PanGestureHandler>
      </GestureHandlerRootView>

      {/* Auto Delete Modal */}
      <Modal
        visible={showAutoDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAutoDeleteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Auto-Delete Settings</Text>
            <Text style={styles.modalSubtitle}>
              Set auto-delete for {autoDeleteCategory.toUpperCase()} call logs
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Enter days (0 to disable)"
              placeholderTextColor={THEME.textLight}
              keyboardType="number-pad"
              value={autoDeleteDays}
              onChangeText={setAutoDeleteDays}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setShowAutoDeleteModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.saveButton]}
                onPress={handleSaveAutoDelete}
              >
                <Text style={styles.saveButtonText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.background },
  header: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.primary, paddingHorizontal: 16, paddingVertical: 12 },
  headerTitle: { fontSize: 20 * fontScale, fontWeight: '700', color: THEME.textOnPrimary, flex: 1 },
  headerTitleContainer: { flex: 1, marginLeft: 8 },
  headerSubtitle: { fontSize: 12 * fontScale, color: THEME.textOnPrimary, opacity: 0.8 },
  backButton: { padding: 8, marginRight: 4 },
  headerButton: { padding: 8 },
  selectionCount: { color: THEME.textOnPrimary, fontSize: 16 * fontScale, fontWeight: '600', marginLeft: 8 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  loadingText: { fontSize: 16 * fontScale, color: THEME.textPrimary, marginTop: 16 },
  permissionContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  permissionTitle: { fontSize: 20 * fontScale, fontWeight: '700', color: THEME.textPrimary, marginTop: 20 },
  permissionText: { fontSize: 14 * fontScale, color: THEME.textSecondary, textAlign: 'center', marginTop: 12 },
  permissionButton: { backgroundColor: THEME.primary, paddingVertical: 14, paddingHorizontal: 32, borderRadius: 10, marginTop: 24 },
  permissionButtonText: { color: THEME.textOnPrimary, fontSize: 16 * fontScale, fontWeight: '600' },
  gestureContainer: { flex: 1 },
  animatedContainer: { flex: 1 },
  tabContainer: { backgroundColor: THEME.surface, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: THEME.border },
  tabScrollContent: { paddingHorizontal: 8 },
  tab: { flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 8, marginHorizontal: 3, borderRadius: 12, backgroundColor: THEME.primaryLight + '15', width: TAB_WIDTH - 6, minWidth: TAB_WIDTH - 6 },
  tabActive: { backgroundColor: THEME.primary },
  tabText: { fontSize: 10 * fontScale, color: THEME.primary, fontWeight: '600', marginTop: 2 },
  tabTextActive: { color: THEME.textOnPrimary },
  tabCount: { fontSize: 9 * fontScale, color: THEME.textLight, marginTop: 1 },
  tabCountActive: { color: THEME.textOnPrimary, opacity: 0.8 },
  autoDeleteBadge: { backgroundColor: THEME.error, borderRadius: 6, paddingHorizontal: 4, paddingVertical: 1, marginTop: 2 },
  autoDeleteBadgeText: { fontSize: 8 * fontScale, color: '#FFFFFF', fontWeight: '700' },
  navArrows: { flexDirection: 'row', justifyContent: 'space-between', position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'box-none' },
  navArrowLeft: { justifyContent: 'center', paddingLeft: 4 },
  navArrowRight: { justifyContent: 'center', paddingRight: 4, marginLeft: 'auto' },
  listContent: { paddingBottom: 20, paddingHorizontal: 16, paddingTop: 8 },
  emptyListContent: { flexGrow: 1, justifyContent: 'center', paddingBottom: 20 },
  callerItem: { flexDirection: 'row', backgroundColor: THEME.surface, borderRadius: 12, padding: 14, marginBottom: 10, ...SHADOWS.small },
  callerAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: THEME.primary, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  spamAvatar: { backgroundColor: THEME.error + '20' },
  callerContent: { flex: 1 },
  callerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  callerName: { fontSize: 16 * fontScale, fontWeight: '600', color: THEME.textPrimary, flex: 1, marginRight: 8 },
  spamText: { color: THEME.error },
  callerDate: { fontSize: 12 * fontScale, color: THEME.textLight },
  callerInfo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  callTypeIndicator: { flexDirection: 'row', alignItems: 'center' },
  callInfoText: { fontSize: 13 * fontScale, marginLeft: 4 },
  callCountBadge: { backgroundColor: THEME.primary, borderRadius: 10, minWidth: 20, height: 20, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6 },
  callCountText: { fontSize: 11 * fontScale, color: '#FFFFFF', fontWeight: '700' },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyText: { fontSize: 18 * fontScale, fontWeight: '600', color: THEME.textPrimary, marginTop: 16 },
  emptySubText: { fontSize: 14 * fontScale, color: THEME.textLight, marginTop: 8, textAlign: 'center' },
  callDetailList: { padding: 16 },
  callDetailItem: { flexDirection: 'row', backgroundColor: THEME.surface, borderRadius: 12, padding: 14, marginBottom: 10, alignItems: 'center', ...SHADOWS.small },
  selectedItem: { backgroundColor: THEME.primaryLight + '30', borderColor: THEME.primary, borderWidth: 2 },
  checkbox: { marginRight: 12 },
  callTypeIcon: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  callDetailContent: { flex: 1 },
  callDetailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  callType: { fontSize: 15 * fontScale, fontWeight: '600' },
  callDateTime: { fontSize: 12 * fontScale, color: THEME.textLight },
  callDuration: { fontSize: 13 * fontScale, color: THEME.textSecondary },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: THEME.surface, borderRadius: 16, padding: 24, width: '85%', maxWidth: 340 },
  modalTitle: { fontSize: 20 * fontScale, fontWeight: '700', color: THEME.textPrimary, marginBottom: 8, textAlign: 'center' },
  modalSubtitle: { fontSize: 14 * fontScale, color: THEME.textSecondary, marginBottom: 20, textAlign: 'center' },
  modalInput: { borderWidth: 1, borderColor: THEME.border, borderRadius: 10, padding: 14, fontSize: 16 * fontScale, color: THEME.textPrimary, marginBottom: 20 },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between' },
  modalButton: { flex: 1, paddingVertical: 14, borderRadius: 10, marginHorizontal: 6 },
  cancelButton: { backgroundColor: THEME.border },
  cancelButtonText: { color: THEME.textSecondary, fontSize: 15 * fontScale, fontWeight: '600', textAlign: 'center' },
  saveButton: { backgroundColor: THEME.primary },
  saveButtonText: { color: THEME.textOnPrimary, fontSize: 15 * fontScale, fontWeight: '600', textAlign: 'center' },
  // Debug styles
  debugContainer: { flex: 1, backgroundColor: THEME.background },
  debugHeader: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.surface, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: THEME.border },
  debugCloseBtn: { padding: 8 },
  debugTitle: { flex: 1, fontSize: 18 * fontScale, fontWeight: '600', color: THEME.textPrimary, marginLeft: 8 },
  debugActions: { flexDirection: 'row' },
  debugActionBtn: { padding: 8, marginLeft: 8 },
  debugLogScroll: { flex: 1, padding: 12, backgroundColor: '#1a1a1a' },
  debugLogText: { fontSize: 11 * fontScale, fontFamily: 'monospace', color: '#00ff00', lineHeight: 16 },
  debugNote: { padding: 12, backgroundColor: THEME.surface, fontSize: 12 * fontScale, color: THEME.textSecondary, textAlign: 'center' },
});
