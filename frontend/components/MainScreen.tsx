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
  PanResponder,
  Animated,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSMS, SMSMessage, Conversation } from '../contexts/SMSContext';
import { THEME, SHADOWS } from '../constants/theme';
import MessageCard from '../components/MessageCard';
import OnboardingScreen from '../components/OnboardingScreen';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const fontScale = PixelRatio.getFontScale();
const TAB_WIDTH = 95; // Width of each category tab

const DEFAULT_CATEGORIES = [
  { key: 'all', label: 'All', icon: 'forum' },
  { key: 'otp', label: 'OTP', icon: 'lock' },
  { key: 'transact', label: 'Transact', icon: 'account-balance-wallet' },
  { key: 'promo', label: 'Promo', icon: 'local-offer' },
  { key: 'personal', label: 'Personal', icon: 'person' },
  { key: 'others', label: 'Others', icon: 'more-horiz' },
];

const CATEGORY_ORDER_KEY = 'sms_category_order';

export default function MainScreen() {
  const {
    messages,
    loading,
    refreshMessages,
    isFirstLaunch,
    hasPermission,
    permissionDenied,
    deletedMessagesCount,
    clearDeletedCount,
    autoDeleteSettings,
    setAutoDelete,
    selectedMessages,
    deleteMessages,
    clearSelection,
  } = useSMS();

  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [currentCategoryIndex, setCurrentCategoryIndex] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [showAutoDeleteModal, setShowAutoDeleteModal] = useState(false);
  const [autoDeleteCategory, setAutoDeleteCategory] = useState('');
  const [autoDeleteDays, setAutoDeleteDays] = useState('');
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [showReorderModal, setShowReorderModal] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const tabScrollRef = useRef<ScrollView>(null);
  const flatListRef = useRef<FlatList>(null);
  
  // Swipe gesture state
  const swipeX = useRef(new Animated.Value(0)).current;
  const swipeStartX = useRef(0);
  
  // Pan responder for swipe gestures on the list
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (evt, gestureState) => {
        // Only respond to horizontal swipes
        const isHorizontalSwipe = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) && Math.abs(gestureState.dx) > 10;
        return isHorizontalSwipe;
      },
      onPanResponderGrant: () => {
        swipeStartX.current = 0;
      },
      onPanResponderMove: (evt, gestureState) => {
        swipeX.setValue(gestureState.dx);
      },
      onPanResponderRelease: (evt, gestureState) => {
        const swipeThreshold = SCREEN_WIDTH * 0.25; // 25% of screen width
        
        if (gestureState.dx > swipeThreshold) {
          // Swiped right - go to previous category
          if (currentCategoryIndex > 0) {
            handleCategoryChange(currentCategoryIndex - 1);
          }
        } else if (gestureState.dx < -swipeThreshold) {
          // Swiped left - go to next category
          if (currentCategoryIndex < categories.length - 1) {
            handleCategoryChange(currentCategoryIndex + 1);
          }
        }
        
        // Reset swipe animation
        Animated.spring(swipeX, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  // Load category order on mount
  useEffect(() => {
    loadCategoryOrder();
  }, []);

  const loadCategoryOrder = async () => {
    try {
      const savedOrder = await AsyncStorage.getItem(CATEGORY_ORDER_KEY);
      if (savedOrder) {
        const orderKeys = JSON.parse(savedOrder);
        const reorderedCategories = orderKeys
          .map((key: string) => DEFAULT_CATEGORIES.find(c => c.key === key))
          .filter(Boolean);
        // Add any missing categories
        DEFAULT_CATEGORIES.forEach(cat => {
          if (!reorderedCategories.find((c: any) => c.key === cat.key)) {
            reorderedCategories.push(cat);
          }
        });
        setCategories(reorderedCategories);
      }
    } catch (error) {
      console.error('Error loading category order:', error);
    }
  };

  const saveCategoryOrder = async (newOrder: typeof DEFAULT_CATEGORIES) => {
    try {
      const orderKeys = newOrder.map(c => c.key);
      await AsyncStorage.setItem(CATEGORY_ORDER_KEY, JSON.stringify(orderKeys));
      setCategories(newOrder);
    } catch (error) {
      console.error('Error saving category order:', error);
    }
  };

  const moveCategory = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    const newCategories = [...categories];
    const [removed] = newCategories.splice(fromIndex, 1);
    newCategories.splice(toIndex, 0, removed);
    saveCategoryOrder(newCategories);
  };

  // Show deleted messages count alert on app open
  useEffect(() => {
    if (deletedMessagesCount > 0) {
      Alert.alert(
        'Auto-Cleanup Complete',
        `${deletedMessagesCount} expired message(s) were automatically deleted based on your settings.`,
        [{ text: 'OK', onPress: clearDeletedCount }]
      );
    }
  }, [deletedMessagesCount]);

  // Check if should show onboarding
  useEffect(() => {
    if (!isFirstLaunch && hasPermission) {
      setShowOnboarding(false);
    }
  }, [isFirstLaunch, hasPermission]);

  // Scroll to active category tab - improved to center the tab
  useEffect(() => {
    if (tabScrollRef.current && currentCategoryIndex >= 0) {
      // Calculate scroll position to center the active tab
      const tabOffset = currentCategoryIndex * TAB_WIDTH;
      const centerOffset = (SCREEN_WIDTH - TAB_WIDTH) / 2;
      const scrollPosition = Math.max(0, tabOffset - centerOffset + 40);
      
      setTimeout(() => {
        tabScrollRef.current?.scrollTo({ x: scrollPosition, animated: true });
      }, 100);
    }
  }, [currentCategoryIndex]);

  const currentCategory = categories[currentCategoryIndex]?.key || 'all';

  // Filter messages by category
  const filteredMessages = React.useMemo(() => {
    if (currentCategory === 'all') return messages;
    return messages.filter(m => m.category === currentCategory);
  }, [messages, currentCategory]);

  // Group messages into conversations by processed sender ID
  const conversations = React.useMemo(() => {
    const grouped = new Map<string, Conversation>();

    filteredMessages.forEach(msg => {
      const sender = msg.displayAddress; // This is now the processed ID (e.g., SBICRD)
      if (!grouped.has(sender)) {
        grouped.set(sender, {
          sender: sender, // Processed sender (SBICRD)
          category: msg.category,
          messages: [],
          lastMessage: msg,
          lastDate: msg.date,
          unreadCount: 0,
        });
      }
      const conv = grouped.get(sender)!;
      conv.messages.push(msg);
      if (msg.date > conv.lastDate) {
        conv.lastMessage = msg;
        conv.lastDate = msg.date;
      }
    });

    return Array.from(grouped.values()).sort((a, b) => b.lastDate - a.lastDate);
  }, [filteredMessages]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshMessages();
    setRefreshing(false);
  }, [refreshMessages]);

  const handleCategoryChange = (index: number) => {
    setCurrentCategoryIndex(index);
    setSelectedConversation(null);
    clearSelection();
  };

  const handleSwipe = (direction: 'left' | 'right') => {
    if (direction === 'left' && currentCategoryIndex < categories.length - 1) {
      handleCategoryChange(currentCategoryIndex + 1);
    } else if (direction === 'right' && currentCategoryIndex > 0) {
      handleCategoryChange(currentCategoryIndex - 1);
    }
  };

  const handleCategoryLongPress = (category: string, index: number) => {
    Alert.alert(
      'Category Options',
      `Options for ${category.toUpperCase()}`,
      [
        {
          text: 'Set Auto-Delete',
          onPress: () => {
            if (category !== 'all') {
              setAutoDeleteCategory(category);
              setAutoDeleteDays(autoDeleteSettings[category]?.toString() || '');
              setShowAutoDeleteModal(true);
            } else {
              Alert.alert('Info', 'Cannot set auto-delete for "All" category');
            }
          },
        },
        {
          text: 'Reorder Categories',
          onPress: () => setShowReorderModal(true),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handleSetAutoDelete = async () => {
    const days = parseInt(autoDeleteDays);
    if (isNaN(days) || days < 1) {
      Alert.alert('Invalid', 'Please enter a valid number of days (minimum 1)');
      return;
    }
    await setAutoDelete(autoDeleteCategory, days);
    setShowAutoDeleteModal(false);
  };

  const handleDeleteSelected = () => {
    if (selectedMessages.length === 0) return;
    Alert.alert(
      'Delete Messages',
      `Delete ${selectedMessages.length} selected message(s)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteMessages(selectedMessages) },
      ]
    );
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m`;
    if (diffHours < 24) return `${diffHours}h`;
    if (diffDays < 7) return `${diffDays}d`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const getCategoryColor = (category: string) => {
    return THEME.categories[category as keyof typeof THEME.categories] || THEME.categories.others;
  };

  const getCategoryIcon = (category: string) => {
    const cat = categories.find(c => c.key === category);
    return cat?.icon || 'inbox';
  };

  // Show onboarding if first launch
  if (showOnboarding && (isFirstLaunch || permissionDenied)) {
    return <OnboardingScreen onComplete={() => setShowOnboarding(false)} />;
  }

  // Render conversation detail view
  if (selectedConversation) {
    // Get unique original senders from this conversation
    const originalSenders = [...new Set(selectedConversation.messages.map(m => m.address))];
    
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setSelectedConversation(null)} style={styles.backButton}>
            <MaterialIcons name="arrow-back" size={24} color={THEME.textOnPrimary} />
          </TouchableOpacity>
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle}>{selectedConversation.sender}</Text>
            <Text style={styles.headerSubtitle}>
              {originalSenders.length > 1 
                ? `${originalSenders.length} senders: ${originalSenders.slice(0, 2).join(', ')}${originalSenders.length > 2 ? '...' : ''}`
                : originalSenders[0]
              }
            </Text>
          </View>
          <TouchableOpacity onPress={onRefresh} style={styles.refreshButton}>
            <MaterialIcons name="refresh" size={24} color={THEME.textOnPrimary} />
          </TouchableOpacity>
          {selectedMessages.length > 0 && (
            <TouchableOpacity onPress={handleDeleteSelected} style={styles.deleteButton}>
              <MaterialIcons name="delete" size={24} color={THEME.textOnPrimary} />
            </TouchableOpacity>
          )}
        </View>

        <FlatList
          data={selectedConversation.messages.sort((a, b) => b.date - a.date)}
          renderItem={({ item }) => (
            <View style={styles.messageWithSender}>
              <Text style={styles.originalSenderLabel}>{item.address}</Text>
              <MessageCard
                message={item}
                showCopyButton={item.category === 'otp'}
              />
            </View>
          )}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.messageList}
          showsVerticalScrollIndicator={true}
          bounces={true}
          overScrollMode="always"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[THEME.primary]}
              tintColor={THEME.primary}
            />
          }
        />
      </SafeAreaView>
    );
  }

  // Main view
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>All Conversations</Text>
        <TouchableOpacity onPress={onRefresh} style={styles.refreshButton}>
          <MaterialIcons name="refresh" size={24} color={THEME.textOnPrimary} />
        </TouchableOpacity>
      </View>

      {/* Category Tabs at Top - Scrollable */}
      <View style={styles.tabContainer}>
        <ScrollView
          ref={tabScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabScrollContent}
          bounces={false}
        >
          {categories.map((cat, index) => (
            <TouchableOpacity
              key={cat.key}
              style={[
                styles.tab,
                currentCategoryIndex === index && styles.tabActive,
              ]}
              onPress={() => handleCategoryChange(index)}
              onLongPress={() => handleCategoryLongPress(cat.key, index)}
              delayLongPress={500}
            >
              <MaterialIcons
                name={cat.icon as any}
                size={18}
                color={currentCategoryIndex === index ? THEME.textOnPrimary : THEME.primary}
              />
              <Text
                style={[
                  styles.tabText,
                  currentCategoryIndex === index && styles.tabTextActive,
                ]}
              >
                {cat.label}
              </Text>
              {autoDeleteSettings[cat.key] && (
                <View style={styles.autoDeleteBadge}>
                  <Text style={styles.autoDeleteBadgeText}>{autoDeleteSettings[cat.key]}d</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
        
        {/* Navigation arrows */}
        <View style={styles.navArrows}>
          {currentCategoryIndex > 0 && (
            <TouchableOpacity 
              style={styles.navArrowLeft}
              onPress={() => handleSwipe('right')}
            >
              <MaterialIcons name="chevron-left" size={24} color={THEME.primary} />
            </TouchableOpacity>
          )}
          {currentCategoryIndex < categories.length - 1 && (
            <TouchableOpacity 
              style={styles.navArrowRight}
              onPress={() => handleSwipe('left')}
            >
              <MaterialIcons name="chevron-right" size={24} color={THEME.primary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Current category indicator */}
      <View style={styles.categoryIndicator}>
        <Text style={styles.categoryIndicatorText}>
          {categories[currentCategoryIndex]?.label} ({filteredMessages.length} messages)
        </Text>
        <Text style={styles.swipeHintText}>
          {currentCategoryIndex > 0 && '← '}{categories[currentCategoryIndex]?.label}{currentCategoryIndex < categories.length - 1 && ' →'}
        </Text>
      </View>

      {/* Selection toolbar */}
      {selectedMessages.length > 0 && (
        <View style={styles.selectionToolbar}>
          <Text style={styles.selectionText}>{selectedMessages.length} selected</Text>
          <TouchableOpacity onPress={clearSelection} style={styles.selectionButton}>
            <Text style={styles.selectionButtonText}>Clear</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleDeleteSelected} style={[styles.selectionButton, styles.deleteSelectionButton]}>
            <MaterialIcons name="delete" size={18} color={THEME.error} />
            <Text style={[styles.selectionButtonText, { color: THEME.error }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Conversations List - With swipe gestures for category navigation */}
      <Animated.View 
        style={[styles.listContainer, { transform: [{ translateX: swipeX }] }]}
        {...panResponder.panHandlers}
      >
        <FlatList
          ref={flatListRef}
          data={conversations}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.conversationItem}
              onPress={() => setSelectedConversation(item)}
              activeOpacity={0.7}
            >
              <View style={[styles.avatar, { backgroundColor: getCategoryColor(item.category) }]}>
                <MaterialIcons name={getCategoryIcon(item.category) as any} size={24} color="#FFFFFF" />
              </View>
              <View style={styles.conversationContent}>
                <View style={styles.conversationHeader}>
                  <Text style={styles.senderName} numberOfLines={1}>{item.sender}</Text>
                  <Text style={styles.timestamp}>{formatDate(item.lastDate)}</Text>
                </View>
                <View style={styles.messagePreview}>
                  <Text style={styles.lastMessage} numberOfLines={2}>
                    {item.lastMessage.body}
                  </Text>
                  {item.messages.length > 1 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{item.messages.length}</Text>
                    </View>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          )}
          keyExtractor={item => item.sender}
          contentContainerStyle={conversations.length === 0 ? styles.emptyListContent : styles.listContent}
          showsVerticalScrollIndicator={true}
          bounces={true}
          scrollEnabled={true}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[THEME.primary]}
              tintColor={THEME.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialIcons name="chat-bubble-outline" size={64} color={THEME.textLight} />
              <Text style={styles.emptyText}>No messages</Text>
              <Text style={styles.emptySubText}>
                {currentCategory === 'all'
                  ? 'Pull down to refresh'
                  : `No ${currentCategory.toUpperCase()} messages found`}
              </Text>
            </View>
          }
        />
      </Animated.View>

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
              Set auto-deletion period for {autoDeleteCategory.toUpperCase()} messages
            </Text>
            
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.input}
                placeholder="Number of days"
                keyboardType="numeric"
                value={autoDeleteDays}
                onChangeText={setAutoDeleteDays}
                placeholderTextColor={THEME.textLight}
              />
              <Text style={styles.inputSuffix}>days</Text>
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setShowAutoDeleteModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.confirmButton]}
                onPress={handleSetAutoDelete}
              >
                <Text style={styles.confirmButtonText}>Set</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Reorder Categories Modal */}
      <Modal
        visible={showReorderModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowReorderModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.reorderModal}>
            <Text style={styles.modalTitle}>Reorder Categories</Text>
            <Text style={styles.modalSubtitle}>Tap arrows to move categories</Text>
            
            <View style={styles.reorderList}>
              {categories.map((cat, index) => (
                <View key={cat.key} style={styles.reorderItem}>
                  <View style={styles.reorderItemContent}>
                    <MaterialIcons name={cat.icon as any} size={20} color={THEME.primary} />
                    <Text style={styles.reorderItemText}>{cat.label}</Text>
                  </View>
                  <View style={styles.reorderButtons}>
                    {index > 0 && (
                      <TouchableOpacity 
                        style={styles.reorderButton}
                        onPress={() => moveCategory(index, index - 1)}
                      >
                        <MaterialIcons name="arrow-upward" size={20} color={THEME.primary} />
                      </TouchableOpacity>
                    )}
                    {index < categories.length - 1 && (
                      <TouchableOpacity 
                        style={styles.reorderButton}
                        onPress={() => moveCategory(index, index + 1)}
                      >
                        <MaterialIcons name="arrow-downward" size={20} color={THEME.primary} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={[styles.modalButton, styles.confirmButton, { marginTop: 16 }]}
              onPress={() => setShowReorderModal(false)}
            >
              <Text style={styles.confirmButtonText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.background,
  },
  listContainer: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: THEME.primary,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerTitleContainer: {
    flex: 1,
    marginLeft: 12,
  },
  headerTitle: {
    fontSize: 20 * fontScale,
    fontWeight: 'bold',
    color: THEME.textOnPrimary,
  },
  headerSubtitle: {
    fontSize: 11 * fontScale,
    color: THEME.textOnPrimary,
    opacity: 0.8,
    marginTop: 2,
  },
  backButton: {
    padding: 4,
  },
  refreshButton: {
    padding: 8,
  },
  deleteButton: {
    padding: 8,
    marginLeft: 8,
  },
  tabContainer: {
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    position: 'relative',
    ...SHADOWS.small,
  },
  tabScrollContent: {
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginHorizontal: 4,
    borderRadius: 20,
    backgroundColor: THEME.primaryLight + '15',
    width: TAB_WIDTH - 8,
    minWidth: TAB_WIDTH - 8,
  },
  tabActive: {
    backgroundColor: THEME.primary,
  },
  tabText: {
    fontSize: 12 * fontScale,
    fontWeight: '600',
    color: THEME.primary,
    marginLeft: 4,
  },
  tabTextActive: {
    color: THEME.textOnPrimary,
  },
  autoDeleteBadge: {
    backgroundColor: THEME.warning,
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    marginLeft: 4,
  },
  autoDeleteBadgeText: {
    fontSize: 8 * fontScale,
    fontWeight: 'bold',
    color: THEME.textPrimary,
  },
  navArrows: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  navArrowLeft: {
    backgroundColor: THEME.surface + 'E0',
    borderRadius: 20,
    padding: 4,
    marginLeft: 2,
  },
  navArrowRight: {
    backgroundColor: THEME.surface + 'E0',
    borderRadius: 20,
    padding: 4,
    marginRight: 2,
  },
  categoryIndicator: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: THEME.surfaceSecondary,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  categoryIndicatorText: {
    fontSize: 13 * fontScale,
    fontWeight: '600',
    color: THEME.textPrimary,
  },
  swipeHintText: {
    fontSize: 11 * fontScale,
    color: THEME.textLight,
  },
  selectionToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  selectionText: {
    flex: 1,
    fontSize: 14 * fontScale,
    color: THEME.textPrimary,
    fontWeight: '500',
  },
  selectionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginLeft: 8,
    borderRadius: 16,
    backgroundColor: THEME.primaryLight + '20',
  },
  deleteSelectionButton: {
    backgroundColor: THEME.error + '15',
  },
  selectionButtonText: {
    fontSize: 13 * fontScale,
    fontWeight: '600',
    color: THEME.primary,
    marginLeft: 4,
  },
  listContent: {
    paddingBottom: 20,
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 20,
  },
  conversationItem: {
    flexDirection: 'row',
    padding: 16,
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  conversationContent: {
    flex: 1,
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  senderName: {
    fontSize: 15 * fontScale,
    fontWeight: '600',
    color: THEME.textPrimary,
    flex: 1,
    marginRight: 8,
  },
  timestamp: {
    fontSize: 12 * fontScale,
    color: THEME.textLight,
  },
  messagePreview: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lastMessage: {
    fontSize: 13 * fontScale,
    color: THEME.textSecondary,
    flex: 1,
    lineHeight: 18,
  },
  badge: {
    backgroundColor: THEME.primary,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginLeft: 8,
    minWidth: 24,
    alignItems: 'center',
  },
  badgeText: {
    fontSize: 11 * fontScale,
    fontWeight: '600',
    color: THEME.textOnPrimary,
  },
  messageList: {
    padding: 12,
  },
  messageWithSender: {
    marginBottom: 8,
  },
  originalSenderLabel: {
    fontSize: 10 * fontScale,
    color: THEME.textLight,
    marginBottom: 4,
    marginLeft: 4,
    fontWeight: '500',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 80,
  },
  emptyText: {
    fontSize: 18 * fontScale,
    fontWeight: '600',
    color: THEME.textLight,
    marginTop: 16,
  },
  emptySubText: {
    fontSize: 14 * fontScale,
    color: THEME.textLight,
    marginTop: 8,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 24,
    width: '85%',
    maxWidth: 340,
  },
  reorderModal: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 24,
    width: '90%',
    maxWidth: 400,
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: 20 * fontScale,
    fontWeight: 'bold',
    color: THEME.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 14 * fontScale,
    color: THEME.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16 * fontScale,
    color: THEME.textPrimary,
  },
  inputSuffix: {
    fontSize: 14 * fontScale,
    color: THEME.textSecondary,
    marginLeft: 8,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: THEME.surfaceSecondary,
    marginRight: 8,
  },
  cancelButtonText: {
    fontSize: 15 * fontScale,
    fontWeight: '600',
    color: THEME.textSecondary,
  },
  confirmButton: {
    backgroundColor: THEME.primary,
    marginLeft: 8,
  },
  confirmButtonText: {
    fontSize: 15 * fontScale,
    fontWeight: '600',
    color: THEME.textOnPrimary,
  },
  reorderList: {
    marginBottom: 8,
  },
  reorderItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: THEME.surfaceSecondary,
    borderRadius: 8,
    marginBottom: 8,
  },
  reorderItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  reorderItemText: {
    fontSize: 15 * fontScale,
    color: THEME.textPrimary,
    marginLeft: 12,
    fontWeight: '500',
  },
  reorderButtons: {
    flexDirection: 'row',
  },
  reorderButton: {
    padding: 8,
    marginLeft: 4,
    backgroundColor: THEME.primaryLight + '20',
    borderRadius: 8,
  },
});
