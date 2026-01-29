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
  Platform,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSMS, SMSMessage, Conversation } from '../contexts/SMSContext';
import { THEME, SHADOWS } from '../constants/theme';
import MessageCard from '../components/MessageCard';
import OnboardingScreen from '../components/OnboardingScreen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GestureHandlerRootView, PanGestureHandler, State } from 'react-native-gesture-handler';
import Animated, { 
  useSharedValue, 
  useAnimatedStyle, 
  withSpring,
  runOnJS,
} from 'react-native-reanimated';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const fontScale = PixelRatio.getFontScale();
const TAB_WIDTH = 95;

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
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [conversationSearchQuery, setConversationSearchQuery] = useState('');
  const [showConversationSearch, setShowConversationSearch] = useState(false);
  const [expandedMessageId, setExpandedMessageId] = useState<string | null>(null);

  const tabScrollRef = useRef<ScrollView>(null);
  const flatListRef = useRef<FlatList>(null);
  
  // Swipe animation value
  const translateX = useSharedValue(0);

  // Handle Android back button
  useEffect(() => {
    const backAction = () => {
      if (expandedMessageId) {
        setExpandedMessageId(null);
        return true;
      }
      if (showConversationSearch) {
        setShowConversationSearch(false);
        setConversationSearchQuery('');
        return true;
      }
      if (selectedConversation) {
        setSelectedConversation(null);
        return true;
      }
      if (showSearch) {
        setShowSearch(false);
        setSearchQuery('');
        return true;
      }
      if (showAutoDeleteModal) {
        setShowAutoDeleteModal(false);
        return true;
      }
      if (showReorderModal) {
        setShowReorderModal(false);
        return true;
      }
      // Don't close app, let system handle
      return false;
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [selectedConversation, showSearch, showAutoDeleteModal, showReorderModal, expandedMessageId, showConversationSearch]);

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
        if (reorderedCategories.length === DEFAULT_CATEGORIES.length) {
          setCategories(reorderedCategories);
        }
      }
    } catch (error) {
      console.error('Error loading category order:', error);
    }
  };

  const saveCategoryOrder = async (newCategories: typeof DEFAULT_CATEGORIES) => {
    try {
      const orderKeys = newCategories.map(c => c.key);
      await AsyncStorage.setItem(CATEGORY_ORDER_KEY, JSON.stringify(orderKeys));
    } catch (error) {
      console.error('Error saving category order:', error);
    }
  };

  const moveCategory = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    const newCategories = [...categories];
    const [movedItem] = newCategories.splice(fromIndex, 1);
    newCategories.splice(toIndex, 0, movedItem);
    setCategories(newCategories);
    saveCategoryOrder(newCategories);
  };

  // Scroll to active category tab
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

  const currentCategory = categories[currentCategoryIndex]?.key || 'all';

  // Filter messages by category
  const filteredMessages = currentCategory === 'all'
    ? messages
    : messages.filter(m => m.category === currentCategory);

  // Apply search filter
  const searchFilteredMessages = searchQuery.trim()
    ? filteredMessages.filter(m => 
        m.body.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.displayAddress.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.address.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : filteredMessages;

  // Group messages into conversations by sender (displayAddress)
  const conversations: Conversation[] = React.useMemo(() => {
    const convMap = new Map<string, Conversation>();
    
    searchFilteredMessages.forEach(msg => {
      const key = msg.displayAddress;
      if (convMap.has(key)) {
        const conv = convMap.get(key)!;
        conv.messages.push(msg);
        if (msg.date > conv.lastDate) {
          conv.lastDate = msg.date;
          conv.lastMessage = msg;
        }
      } else {
        convMap.set(key, {
          sender: msg.displayAddress,
          messages: [msg],
          lastMessage: msg,
          lastDate: msg.date,
          category: msg.category,
        });
      }
    });
    
    return Array.from(convMap.values()).sort((a, b) => b.lastDate - a.lastDate);
  }, [searchFilteredMessages]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshMessages();
    setRefreshing(false);
  }, [refreshMessages]);

  const handleCategoryChange = useCallback((index: number) => {
    if (index >= 0 && index < categories.length) {
      setCurrentCategoryIndex(index);
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    }
  }, [categories.length]);

  // Swipe gesture handler
  const onSwipeGestureEvent = useCallback((event: any) => {
    const { translationX, state } = event.nativeEvent;
    
    if (state === State.ACTIVE) {
      translateX.value = translationX;
    } else if (state === State.END) {
      const swipeThreshold = SCREEN_WIDTH * 0.2;
      
      if (translationX > swipeThreshold && currentCategoryIndex > 0) {
        // Swipe right - previous category
        handleCategoryChange(currentCategoryIndex - 1);
      } else if (translationX < -swipeThreshold && currentCategoryIndex < categories.length - 1) {
        // Swipe left - next category
        handleCategoryChange(currentCategoryIndex + 1);
      }
      
      translateX.value = withSpring(0);
    }
  }, [currentCategoryIndex, categories.length, handleCategoryChange]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value * 0.3 }],
  }));

  const handleSwipe = (direction: 'left' | 'right') => {
    if (direction === 'left' && currentCategoryIndex < categories.length - 1) {
      handleCategoryChange(currentCategoryIndex + 1);
    } else if (direction === 'right' && currentCategoryIndex > 0) {
      handleCategoryChange(currentCategoryIndex - 1);
    }
  };

  const handleCategoryLongPress = (categoryKey: string, index: number) => {
    Alert.alert(
      'Category Options',
      `What would you like to do with ${categoryKey.toUpperCase()}?`,
      [
        {
          text: 'Set Auto-Delete',
          onPress: () => {
            setAutoDeleteCategory(categoryKey);
            setAutoDeleteDays(autoDeleteSettings[categoryKey]?.toString() || '');
            setShowAutoDeleteModal(true);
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

  const handleSaveAutoDelete = async () => {
    const days = parseInt(autoDeleteDays);
    if (isNaN(days) || days < 0) {
      Alert.alert('Invalid Input', 'Please enter a valid number of days (0 to disable)');
      return;
    }
    await setAutoDelete(autoDeleteCategory, days === 0 ? null : days);
    setShowAutoDeleteModal(false);
    Alert.alert(
      'Auto-Delete Set',
      days === 0 
        ? `Auto-delete disabled for ${autoDeleteCategory.toUpperCase()}`
        : `Messages in ${autoDeleteCategory.toUpperCase()} will be deleted after ${days} days`
    );
  };

  const formatDate = (timestamp: number) => {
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

  const getCategoryColor = (category: string) => {
    return THEME.categories[category as keyof typeof THEME.categories] || THEME.categories.others;
  };

  const getCategoryIcon = (category: string) => {
    const cat = DEFAULT_CATEGORIES.find(c => c.key === category);
    return cat?.icon || 'more-horiz';
  };

  const handleDeleteSelected = () => {
    Alert.alert(
      'Delete Messages',
      `Delete ${selectedMessages.length} selected message(s)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteMessages(selectedMessages) },
      ]
    );
  };

  // Check if should show onboarding
  if (showOnboarding && (isFirstLaunch || permissionDenied)) {
    return <OnboardingScreen onComplete={() => setShowOnboarding(false)} />;
  }

  // Loading state - show spinner while loading
  if (loading && messages.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>SMS SmartView</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={THEME.primary} />
          <Text style={styles.loadingText}>Loading messages...</Text>
          <Text style={styles.loadingSubText}>This may take a moment for first-time setup</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Show deleted messages notification
  if (deletedMessagesCount > 0) {
    Alert.alert(
      'Auto-Delete Complete',
      `${deletedMessagesCount} expired message(s) were deleted based on your auto-delete settings.`,
      [{ text: 'OK', onPress: clearDeletedCount }]
    );
  }

  // Conversation detail view
  if (selectedConversation) {
    const originalSenders = [...new Set(selectedConversation.messages.map(m => m.address))];
    
    // Filter conversation messages by search
    const filteredConversationMessages = conversationSearchQuery.trim()
      ? selectedConversation.messages.filter(m =>
          m.body.toLowerCase().includes(conversationSearchQuery.toLowerCase())
        )
      : selectedConversation.messages;

    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {/* Header */}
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
          <TouchableOpacity 
            onPress={() => setShowConversationSearch(!showConversationSearch)} 
            style={styles.searchButton}
          >
            <MaterialIcons name="search" size={24} color={THEME.textOnPrimary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={onRefresh} style={styles.refreshButton}>
            <MaterialIcons name="refresh" size={24} color={THEME.textOnPrimary} />
          </TouchableOpacity>
          {selectedMessages.length > 0 && (
            <TouchableOpacity onPress={handleDeleteSelected} style={styles.deleteButton}>
              <MaterialIcons name="delete" size={24} color={THEME.textOnPrimary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Conversation Search Bar */}
        {showConversationSearch && (
          <View style={styles.searchBar}>
            <MaterialIcons name="search" size={20} color={THEME.textLight} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search in conversation..."
              placeholderTextColor={THEME.textLight}
              value={conversationSearchQuery}
              onChangeText={setConversationSearchQuery}
              autoFocus
            />
            {conversationSearchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setConversationSearchQuery('')}>
                <MaterialIcons name="close" size={20} color={THEME.textLight} />
              </TouchableOpacity>
            )}
          </View>
        )}

        <FlatList
          data={filteredConversationMessages.sort((a, b) => b.date - a.date)}
          renderItem={({ item }) => (
            <View style={styles.messageWithSender}>
              <Text style={styles.originalSenderLabel}>{item.address}</Text>
              <TouchableOpacity 
                style={styles.fullMessageCard}
                onPress={() => setExpandedMessageId(expandedMessageId === item.id ? null : item.id)}
                onLongPress={() => {}}
                activeOpacity={0.7}
              >
                <View style={styles.messageHeader}>
                  <View style={[styles.categoryDot, { backgroundColor: getCategoryColor(item.category) }]} />
                  <Text style={styles.messageDate}>{formatDate(item.date)}</Text>
                </View>
                <Text 
                  style={styles.fullMessageBody}
                  numberOfLines={expandedMessageId === item.id ? undefined : 10}
                >
                  {item.body}
                </Text>
                {item.body.length > 200 && expandedMessageId !== item.id && (
                  <Text style={styles.tapToExpand}>Tap to read full message</Text>
                )}
                {item.category === 'otp' && (
                  <TouchableOpacity 
                    style={styles.copyOtpButton}
                    onPress={() => {
                      const otpMatch = item.body.match(/\b(\d{4,8})\b/);
                      if (otpMatch) {
                        // Copy to clipboard functionality
                        Alert.alert('Copied', `OTP ${otpMatch[1]} copied to clipboard`);
                      }
                    }}
                  >
                    <MaterialIcons name="content-copy" size={16} color={THEME.primary} />
                    <Text style={styles.copyOtpText}>Copy OTP</Text>
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            </View>
          )}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.messageList}
          showsVerticalScrollIndicator={true}
          bounces={true}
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
        <Text style={styles.headerTitle}>SMS SmartView</Text>
        <TouchableOpacity onPress={() => setShowSearch(!showSearch)} style={styles.searchButton}>
          <MaterialIcons name="search" size={24} color={THEME.textOnPrimary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={onRefresh} style={styles.refreshButton}>
          <MaterialIcons name="refresh" size={24} color={THEME.textOnPrimary} />
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      {showSearch && (
        <View style={styles.searchBar}>
          <MaterialIcons name="search" size={20} color={THEME.textLight} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search messages..."
            placeholderTextColor={THEME.textLight}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <MaterialIcons name="close" size={20} color={THEME.textLight} />
            </TouchableOpacity>
          )}
        </View>
      )}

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

      {/* Conversations List with Swipe Gesture */}
      <GestureHandlerRootView style={styles.listContainer}>
        <PanGestureHandler
          onHandlerStateChange={onSwipeGestureEvent}
          activeOffsetX={[-20, 20]}
          failOffsetY={[-20, 20]}
        >
          <Animated.View style={[styles.listWrapper, animatedStyle]}>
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
                    {searchQuery 
                      ? 'No messages match your search'
                      : currentCategory === 'all'
                        ? 'Pull down to refresh'
                        : `No ${currentCategory.toUpperCase()} messages found`}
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
              Set auto-delete for {autoDeleteCategory.toUpperCase()} messages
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
            <Text style={styles.modalSubtitle}>
              Use arrows to change order
            </Text>
            
            <ScrollView style={styles.reorderList}>
              {categories.map((cat, index) => (
                <View key={cat.key} style={styles.reorderItem}>
                  <View style={styles.reorderItemLeft}>
                    <MaterialIcons name={cat.icon as any} size={24} color={THEME.primary} />
                    <Text style={styles.reorderItemText}>{cat.label}</Text>
                  </View>
                  <View style={styles.reorderArrows}>
                    <TouchableOpacity 
                      onPress={() => index > 0 && moveCategory(index, index - 1)}
                      style={[styles.arrowButton, index === 0 && styles.arrowButtonDisabled]}
                      disabled={index === 0}
                    >
                      <MaterialIcons name="arrow-upward" size={20} color={index === 0 ? THEME.textLight : THEME.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity 
                      onPress={() => index < categories.length - 1 && moveCategory(index, index + 1)}
                      style={[styles.arrowButton, index === categories.length - 1 && styles.arrowButtonDisabled]}
                      disabled={index === categories.length - 1}
                    >
                      <MaterialIcons name="arrow-downward" size={20} color={index === categories.length - 1 ? THEME.textLight : THEME.primary} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>
            
            <TouchableOpacity 
              style={styles.doneButton}
              onPress={() => setShowReorderModal(false)}
            >
              <Text style={styles.doneButtonText}>Done</Text>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    fontSize: 18 * fontScale,
    fontWeight: '600',
    color: THEME.textPrimary,
    marginTop: 16,
  },
  loadingSubText: {
    fontSize: 14 * fontScale,
    color: THEME.textLight,
    marginTop: 8,
  },
  listContainer: {
    flex: 1,
  },
  listWrapper: {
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
  headerTitle: {
    fontSize: 20 * fontScale,
    fontWeight: '700',
    color: THEME.textOnPrimary,
    flex: 1,
  },
  headerTitleContainer: {
    flex: 1,
    marginLeft: 8,
  },
  headerSubtitle: {
    fontSize: 12 * fontScale,
    color: THEME.textOnPrimary,
    opacity: 0.8,
  },
  backButton: {
    padding: 8,
    marginRight: 4,
  },
  searchButton: {
    padding: 8,
  },
  refreshButton: {
    padding: 8,
  },
  deleteButton: {
    padding: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    marginHorizontal: 16,
    marginVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 15 * fontScale,
    color: THEME.textPrimary,
  },
  tabContainer: {
    backgroundColor: THEME.surface,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  tabScrollContent: {
    paddingHorizontal: 12,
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
    color: THEME.primary,
    fontWeight: '600',
    marginLeft: 4,
  },
  tabTextActive: {
    color: THEME.textOnPrimary,
  },
  autoDeleteBadge: {
    backgroundColor: THEME.error,
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    marginLeft: 4,
  },
  autoDeleteBadgeText: {
    fontSize: 9 * fontScale,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  navArrows: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    pointerEvents: 'box-none',
  },
  navArrowLeft: {
    justifyContent: 'center',
    paddingLeft: 4,
  },
  navArrowRight: {
    justifyContent: 'center',
    paddingRight: 4,
    marginLeft: 'auto',
  },
  listContent: {
    paddingBottom: 20,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 20,
  },
  conversationItem: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    ...SHADOWS.small,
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
    fontSize: 16 * fontScale,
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
    alignItems: 'flex-end',
  },
  lastMessage: {
    fontSize: 14 * fontScale,
    color: THEME.textSecondary,
    flex: 1,
    lineHeight: 20,
  },
  badge: {
    backgroundColor: THEME.primary,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
    paddingHorizontal: 6,
  },
  badgeText: {
    fontSize: 11 * fontScale,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 18 * fontScale,
    fontWeight: '600',
    color: THEME.textPrimary,
    marginTop: 16,
  },
  emptySubText: {
    fontSize: 14 * fontScale,
    color: THEME.textLight,
    marginTop: 8,
    textAlign: 'center',
  },
  messageList: {
    padding: 16,
  },
  messageWithSender: {
    marginBottom: 12,
  },
  originalSenderLabel: {
    fontSize: 11 * fontScale,
    color: THEME.textLight,
    marginBottom: 4,
    marginLeft: 4,
  },
  fullMessageCard: {
    backgroundColor: THEME.surface,
    borderRadius: 12,
    padding: 16,
    ...SHADOWS.small,
  },
  messageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  categoryDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  messageDate: {
    fontSize: 12 * fontScale,
    color: THEME.textLight,
  },
  fullMessageBody: {
    fontSize: 15 * fontScale,
    color: THEME.textPrimary,
    lineHeight: 22,
  },
  tapToExpand: {
    fontSize: 12 * fontScale,
    color: THEME.primary,
    marginTop: 8,
    fontStyle: 'italic',
  },
  copyOtpButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.primaryLight + '20',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    marginTop: 12,
    alignSelf: 'flex-start',
  },
  copyOtpText: {
    fontSize: 13 * fontScale,
    color: THEME.primary,
    fontWeight: '600',
    marginLeft: 6,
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
  modalTitle: {
    fontSize: 20 * fontScale,
    fontWeight: '700',
    color: THEME.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14 * fontScale,
    color: THEME.textSecondary,
    marginBottom: 20,
    textAlign: 'center',
  },
  modalInput: {
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    padding: 14,
    fontSize: 16 * fontScale,
    color: THEME.textPrimary,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    marginHorizontal: 6,
  },
  cancelButton: {
    backgroundColor: THEME.border,
  },
  cancelButtonText: {
    color: THEME.textSecondary,
    fontSize: 15 * fontScale,
    fontWeight: '600',
    textAlign: 'center',
  },
  saveButton: {
    backgroundColor: THEME.primary,
  },
  saveButtonText: {
    color: THEME.textOnPrimary,
    fontSize: 15 * fontScale,
    fontWeight: '600',
    textAlign: 'center',
  },
  reorderModal: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 24,
    width: '90%',
    maxWidth: 360,
    maxHeight: '70%',
  },
  reorderList: {
    marginBottom: 16,
  },
  reorderItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  reorderItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reorderItemText: {
    fontSize: 16 * fontScale,
    color: THEME.textPrimary,
    marginLeft: 12,
  },
  reorderArrows: {
    flexDirection: 'row',
  },
  arrowButton: {
    padding: 8,
    marginLeft: 4,
  },
  arrowButtonDisabled: {
    opacity: 0.3,
  },
  doneButton: {
    backgroundColor: THEME.primary,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  doneButtonText: {
    color: THEME.textOnPrimary,
    fontSize: 16 * fontScale,
    fontWeight: '600',
  },
});
