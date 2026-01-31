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
  Linking,
  Animated,
} from 'react-native';
import { GestureHandlerRootView, PanGestureHandler, State } from 'react-native-gesture-handler';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSMS, SMSMessage, Conversation } from '../contexts/SMSContext';
import { THEME, SHADOWS } from '../constants/theme';
import OnboardingScreen from '../components/OnboardingScreen';
import CallLogScreen from '../components/CallLogScreen';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const fontScale = PixelRatio.getFontScale();
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;
const TAB_WIDTH = 85;

const DEFAULT_CATEGORIES = [
  { key: 'all', label: 'All', icon: 'forum' },
  { key: 'otp', label: 'OTP', icon: 'lock' },
  { key: 'transact', label: 'Transact', icon: 'account-balance-wallet' },
  { key: 'remind', label: 'Remind', icon: 'notifications' },
  { key: 'promo', label: 'Promo', icon: 'local-offer' },
  { key: 'personal', label: 'Personal', icon: 'person' },
  { key: 'others', label: 'Others', icon: 'more-horiz' },
];

const CATEGORY_ORDER_KEY = 'sms_category_order';

// URL regex pattern for detecting links
const URL_REGEX = /(https?:\/\/[^\s]+)/gi;

// Component to render text with clickable links
const LinkedText = ({ text, style }: { text: string; style?: any }) => {
  const parts = text.split(URL_REGEX);
  
  return (
    <Text style={style}>
      {parts.map((part, index) => {
        if (URL_REGEX.test(part)) {
          return (
            <Text
              key={index}
              style={[style, styles.link]}
              onPress={() => Linking.openURL(part)}
            >
              {part}
            </Text>
          );
        }
        return part;
      })}
    </Text>
  );
};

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
    deleteMessages,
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
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showCallLogs, setShowCallLogs] = useState(false);

  const tabScrollRef = useRef<ScrollView>(null);
  const flatListRef = useRef<FlatList>(null);
  const lastBackPressRef = useRef<number>(0);
  
  // Swipe animation
  const translateX = useRef(new Animated.Value(0)).current;
  const currentIndexRef = useRef(currentCategoryIndex);

  useEffect(() => {
    currentIndexRef.current = currentCategoryIndex;
  }, [currentCategoryIndex]);

  // Handle swipe gesture
  const onGestureEvent = Animated.event(
    [{ nativeEvent: { translationX: translateX } }],
    { useNativeDriver: true }
  );

  const onHandlerStateChange = (event: any) => {
    if (event.nativeEvent.state === State.END) {
      const { translationX: tx, velocityX } = event.nativeEvent;
      const currentIdx = currentIndexRef.current;
      
      // Determine if swipe should trigger page change
      const shouldSwipeLeft = (tx < -SWIPE_THRESHOLD || velocityX < -500) && currentIdx < categories.length - 1;
      const shouldSwipeRight = (tx > SWIPE_THRESHOLD || velocityX > 500) && currentIdx > 0;
      
      if (shouldSwipeLeft) {
        // Animate out to left then change category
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
        // Animate out to right then change category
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
        // Snap back
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          tension: 100,
          friction: 15,
        }).start();
      }
    }
  };

  // Back button handler - app should NOT close on main screen
  useEffect(() => {
    const backAction = () => {
      if (isSelectionMode) {
        setIsSelectionMode(false);
        setSelectedMessageIds([]);
        return true;
      }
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
        setSelectedMessageIds([]);
        setIsSelectionMode(false);
        return true;
      }
      if (showSearch) {
        setShowSearch(false);
        setSearchQuery('');
        return true;
      }
      if (showMenu) {
        setShowMenu(false);
        return true;
      }
      
      // On main screen - double press to exit
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        // Allow exit on double press within 2 seconds
        return false;
      }
      lastBackPressRef.current = now;
      Alert.alert('', 'Press back again to exit');
      return true; // Prevent app from closing
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [selectedConversation, showSearch, showMenu, expandedMessageId, showConversationSearch, isSelectionMode]);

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

  // Helper function to get conversations for a specific category
  const getConversationsForCategory = useCallback((categoryKey: string) => {
    const filteredMsgs = categoryKey === 'all'
      ? messages
      : messages.filter(m => m.category === categoryKey);
    
    const searchFiltered = searchQuery.trim()
      ? filteredMsgs.filter(m =>
          m.body.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.displayAddress.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.address.toLowerCase().includes(searchQuery.toLowerCase())
        )
      : filteredMsgs;

    const convMap = new Map<string, Conversation>();
    searchFiltered.forEach(msg => {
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
          unreadCount: 0,
        });
      }
    });
    return Array.from(convMap.values()).sort((a, b) => b.lastDate - a.lastDate);
  }, [messages, searchQuery]);

  // Current category conversations for backward compatibility
  const conversations = React.useMemo(() => {
    return getConversationsForCategory(currentCategory);
  }, [currentCategory, getConversationsForCategory]);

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

  const handleCategoryLongPress = (categoryKey: string) => {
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
    await setAutoDelete(autoDeleteCategory, days === 0 ? 0 : days);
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

  const formatFullDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getCategoryColor = (category: string) => {
    return THEME.categories[category as keyof typeof THEME.categories] || THEME.categories.others;
  };

  const getCategoryIcon = (category: string) => {
    const cat = DEFAULT_CATEGORIES.find(c => c.key === category);
    return cat?.icon || 'more-horiz';
  };

  // Toggle message selection
  const toggleMessageSelection = (messageId: string) => {
    setSelectedMessageIds(prev => {
      if (prev.includes(messageId)) {
        const newSelection = prev.filter(id => id !== messageId);
        if (newSelection.length === 0) setIsSelectionMode(false);
        return newSelection;
      } else {
        return [...prev, messageId];
      }
    });
  };

  // Handle message long press to start selection
  const handleMessageLongPress = (messageId: string) => {
    setIsSelectionMode(true);
    setSelectedMessageIds([messageId]);
  };

  // Delete selected messages
  const handleDeleteSelected = () => {
    if (selectedMessageIds.length === 0) return;
    Alert.alert(
      'Delete Messages',
      `Delete ${selectedMessageIds.length} selected message(s)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteMessages(selectedMessageIds);
            setSelectedMessageIds([]);
            setIsSelectionMode(false);
          },
        },
      ]
    );
  };

  // Copy selected messages
  const handleCopySelected = async () => {
    if (selectedMessageIds.length === 0) return;
    
    const selectedMsgs = (selectedConversation?.messages || messages)
      .filter(m => selectedMessageIds.includes(m.id))
      .sort((a, b) => a.date - b.date);
    
    let textToCopy = '';
    if (selectedMsgs.length === 1) {
      // Single message - copy only the body
      textToCopy = selectedMsgs[0].body;
    } else {
      // Multiple messages - include sender and datetime
      textToCopy = selectedMsgs.map(m => 
        `[${m.address}] ${formatFullDate(m.date)}\n${m.body}`
      ).join('\n\n---\n\n');
    }
    
    await Clipboard.setStringAsync(textToCopy);
    Alert.alert('Copied', `${selectedMsgs.length} message(s) copied to clipboard`);
    setSelectedMessageIds([]);
    setIsSelectionMode(false);
  };

  // Get message count for category
  const getMessageCount = (categoryKey: string) => {
    if (categoryKey === 'all') return messages.length;
    return messages.filter(m => m.category === categoryKey).length;
  };

  if (showOnboarding && (isFirstLaunch || permissionDenied)) {
    return <OnboardingScreen onComplete={() => setShowOnboarding(false)} />;
  }

  // Show Call Log Management screen
  if (showCallLogs) {
    return <CallLogScreen onBack={() => setShowCallLogs(false)} />;
  }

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

  if (deletedMessagesCount > 0) {
    Alert.alert(
      'Auto-Delete Complete',
      `${deletedMessagesCount} expired message(s) were deleted.`,
      [{ text: 'OK', onPress: clearDeletedCount }]
    );
  }

  // Conversation detail view
  if (selectedConversation) {
    const originalSenders = [...new Set(selectedConversation.messages.map(m => m.address))];
    const filteredConversationMessages = conversationSearchQuery.trim()
      ? selectedConversation.messages.filter(m =>
          m.body.toLowerCase().includes(conversationSearchQuery.toLowerCase())
        )
      : selectedConversation.messages;

    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => {
            setSelectedConversation(null);
            setSelectedMessageIds([]);
            setIsSelectionMode(false);
          }} style={styles.backButton}>
            <MaterialIcons name="arrow-back" size={24} color={THEME.textOnPrimary} />
          </TouchableOpacity>
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle} numberOfLines={1}>{selectedConversation.sender}</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {originalSenders.length > 1 ? `${originalSenders.length} senders` : originalSenders[0]}
            </Text>
          </View>
          
          {isSelectionMode ? (
            <>
              <TouchableOpacity onPress={handleCopySelected} style={styles.headerButton}>
                <MaterialIcons name="content-copy" size={24} color={THEME.textOnPrimary} />
              </TouchableOpacity>
              <TouchableOpacity onPress={handleDeleteSelected} style={styles.headerButton}>
                <MaterialIcons name="delete" size={24} color={THEME.textOnPrimary} />
              </TouchableOpacity>
              <Text style={styles.selectionCount}>{selectedMessageIds.length}</Text>
            </>
          ) : (
            <>
              <TouchableOpacity onPress={() => setShowConversationSearch(!showConversationSearch)} style={styles.headerButton}>
                <MaterialIcons name="search" size={24} color={THEME.textOnPrimary} />
              </TouchableOpacity>
              <TouchableOpacity onPress={onRefresh} style={styles.headerButton}>
                <MaterialIcons name="refresh" size={24} color={THEME.textOnPrimary} />
              </TouchableOpacity>
            </>
          )}
        </View>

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
          renderItem={({ item }) => {
            const isSelected = selectedMessageIds.includes(item.id);
            return (
              <View style={styles.messageWithSender}>
                <Text style={styles.originalSenderLabel}>{item.address}</Text>
                <TouchableOpacity
                  style={[styles.fullMessageCard, isSelected && styles.selectedCard]}
                  onPress={() => {
                    if (isSelectionMode) {
                      toggleMessageSelection(item.id);
                    } else {
                      setExpandedMessageId(expandedMessageId === item.id ? null : item.id);
                    }
                  }}
                  onLongPress={() => handleMessageLongPress(item.id)}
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
                  <View style={styles.messageContentWrapper}>
                    <View style={styles.messageHeader}>
                      <View style={[styles.categoryDot, { backgroundColor: getCategoryColor(item.category) }]} />
                      <Text style={styles.messageDate}>{formatFullDate(item.date)}</Text>
                    </View>
                    <ScrollView
                      style={expandedMessageId === item.id ? styles.expandedMessageScroll : undefined}
                      nestedScrollEnabled={true}
                    >
                      <LinkedText text={item.body} style={styles.fullMessageBody} />
                    </ScrollView>
                    {item.body.length > 200 && expandedMessageId !== item.id && (
                      <Text style={styles.tapToExpand}>Tap to expand</Text>
                    )}
                    {item.category === 'otp' && (
                      <TouchableOpacity
                        style={styles.copyOtpButton}
                        onPress={async () => {
                          const otpMatch = item.body.match(/\b(\d{4,8})\b/);
                          if (otpMatch) {
                            await Clipboard.setStringAsync(otpMatch[1]);
                            Alert.alert('Copied', `OTP ${otpMatch[1]} copied`);
                          }
                        }}
                      >
                        <MaterialIcons name="content-copy" size={16} color={THEME.primary} />
                        <Text style={styles.copyOtpText}>Copy OTP</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </TouchableOpacity>
              </View>
            );
          }}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.messageList}
          showsVerticalScrollIndicator={true}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[THEME.primary]} />
          }
        />
      </SafeAreaView>
    );
  }

  // Main view
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>SMS SmartView</Text>
        <TouchableOpacity onPress={() => setShowSearch(!showSearch)} style={styles.headerButton}>
          <MaterialIcons name="search" size={24} color={THEME.textOnPrimary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={onRefresh} style={styles.headerButton}>
          <MaterialIcons name="refresh" size={24} color={THEME.textOnPrimary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setShowMenu(true)} style={styles.headerButton}>
          <MaterialIcons name="more-vert" size={24} color={THEME.textOnPrimary} />
        </TouchableOpacity>
      </View>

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

      {/* Category Tabs */}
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
                {getMessageCount(cat.key)}
              </Text>
              {autoDeleteSettings[cat.key] && autoDeleteSettings[cat.key] > 0 && (
                <View style={styles.autoDeleteBadge}>
                  <Text style={styles.autoDeleteBadgeText}>{autoDeleteSettings[cat.key]}d</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
        
        <View style={styles.navArrows}>
          {currentCategoryIndex > 0 && (
            <TouchableOpacity style={styles.navArrowLeft} onPress={() => handleCategoryChange(currentCategoryIndex - 1)}>
              <MaterialIcons name="chevron-left" size={24} color={THEME.primary} />
            </TouchableOpacity>
          )}
          {currentCategoryIndex < categories.length - 1 && (
            <TouchableOpacity style={styles.navArrowRight} onPress={() => handleCategoryChange(currentCategoryIndex + 1)}>
              <MaterialIcons name="chevron-right" size={24} color={THEME.primary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Conversations List with Swipe - Show current category */}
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
                      <Text style={styles.lastMessage} numberOfLines={2}>{item.lastMessage.body}</Text>
                      {item.messages.length > 1 && (
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>{item.messages.length}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              )}
              keyExtractor={item => `${currentCategory}-${item.sender}`}
              contentContainerStyle={conversations.length === 0 ? styles.emptyListContent : styles.listContent}
              showsVerticalScrollIndicator={true}
              bounces={true}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[THEME.primary]} />
              }
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <MaterialIcons name="chat-bubble-outline" size={64} color={THEME.textLight} />
                  <Text style={styles.emptyText}>No messages</Text>
                  <Text style={styles.emptySubText}>
                    {searchQuery ? 'No messages match your search' : `No ${categories[currentCategoryIndex]?.label || ''} messages`}
                  </Text>
                </View>
              }
            />
          </Animated.View>
        </PanGestureHandler>
      </GestureHandlerRootView>

      {/* Menu Modal */}
      <Modal visible={showMenu} transparent animationType="fade" onRequestClose={() => setShowMenu(false)}>
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setShowMenu(false)}>
          <View style={styles.menuContent}>
            <TouchableOpacity style={styles.menuItem} onPress={() => {
              setShowMenu(false);
              setShowCallLogs(true);
            }}>
              <MaterialIcons name="phone" size={24} color={THEME.textPrimary} />
              <Text style={styles.menuItemText}>Call Log Management</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Auto Delete Modal */}
      <Modal visible={showAutoDeleteModal} transparent animationType="fade" onRequestClose={() => setShowAutoDeleteModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Auto-Delete Settings</Text>
            <Text style={styles.modalSubtitle}>Set auto-delete for {autoDeleteCategory.toUpperCase()} messages</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Enter days (0 to disable)"
              placeholderTextColor={THEME.textLight}
              keyboardType="number-pad"
              value={autoDeleteDays}
              onChangeText={setAutoDeleteDays}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={[styles.modalButton, styles.cancelButton]} onPress={() => setShowAutoDeleteModal(false)}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, styles.saveButton]} onPress={handleSaveAutoDelete}>
                <Text style={styles.saveButtonText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Reorder Modal */}
      <Modal visible={showReorderModal} transparent animationType="slide" onRequestClose={() => setShowReorderModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.reorderModal}>
            <Text style={styles.modalTitle}>Reorder Categories</Text>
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
            <TouchableOpacity style={styles.doneButton} onPress={() => setShowReorderModal(false)}>
              <Text style={styles.doneButtonText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.background },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  loadingText: { fontSize: 18 * fontScale, fontWeight: '600', color: THEME.textPrimary, marginTop: 16 },
  loadingSubText: { fontSize: 14 * fontScale, color: THEME.textLight, marginTop: 8 },
  gestureContainer: { flex: 1 },
  animatedContainer: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.primary, paddingHorizontal: 16, paddingVertical: 12 },
  headerTitle: { fontSize: 20 * fontScale, fontWeight: '700', color: THEME.textOnPrimary, flex: 1 },
  headerTitleContainer: { flex: 1, marginLeft: 8 },
  headerSubtitle: { fontSize: 12 * fontScale, color: THEME.textOnPrimary, opacity: 0.8 },
  backButton: { padding: 8, marginRight: 4 },
  headerButton: { padding: 8 },
  selectionCount: { color: THEME.textOnPrimary, fontSize: 16 * fontScale, fontWeight: '600', marginLeft: 8 },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.surface, marginHorizontal: 16, marginVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: THEME.border },
  searchInput: { flex: 1, paddingVertical: 10, paddingHorizontal: 8, fontSize: 15 * fontScale, color: THEME.textPrimary },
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
  conversationItem: { flexDirection: 'row', backgroundColor: THEME.surface, borderRadius: 12, padding: 14, marginBottom: 10, ...SHADOWS.small },
  avatar: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  conversationContent: { flex: 1 },
  conversationHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  senderName: { fontSize: 16 * fontScale, fontWeight: '600', color: THEME.textPrimary, flex: 1, marginRight: 8 },
  timestamp: { fontSize: 12 * fontScale, color: THEME.textLight },
  messagePreview: { flexDirection: 'row', alignItems: 'flex-end' },
  lastMessage: { fontSize: 14 * fontScale, color: THEME.textSecondary, flex: 1, lineHeight: 20 },
  badge: { backgroundColor: THEME.primary, borderRadius: 10, minWidth: 20, height: 20, justifyContent: 'center', alignItems: 'center', marginLeft: 8, paddingHorizontal: 6 },
  badgeText: { fontSize: 11 * fontScale, color: '#FFFFFF', fontWeight: '700' },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyText: { fontSize: 18 * fontScale, fontWeight: '600', color: THEME.textPrimary, marginTop: 16 },
  emptySubText: { fontSize: 14 * fontScale, color: THEME.textLight, marginTop: 8, textAlign: 'center' },
  messageList: { padding: 16 },
  messageWithSender: { marginBottom: 12 },
  originalSenderLabel: { fontSize: 11 * fontScale, color: THEME.textLight, marginBottom: 4, marginLeft: 4 },
  fullMessageCard: { flexDirection: 'row', backgroundColor: THEME.surface, borderRadius: 12, padding: 16, ...SHADOWS.small },
  selectedCard: { backgroundColor: THEME.primaryLight + '30', borderColor: THEME.primary, borderWidth: 2 },
  checkbox: { marginRight: 12, justifyContent: 'center' },
  messageContentWrapper: { flex: 1 },
  messageHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  categoryDot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  messageDate: { fontSize: 12 * fontScale, color: THEME.textLight },
  fullMessageBody: { fontSize: 15 * fontScale, color: THEME.textPrimary, lineHeight: 22 },
  link: { color: THEME.primary, textDecorationLine: 'underline' },
  expandedMessageScroll: { maxHeight: 300 },
  tapToExpand: { fontSize: 12 * fontScale, color: THEME.primary, marginTop: 8, fontStyle: 'italic' },
  copyOtpButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: THEME.primaryLight + '20', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, marginTop: 12, alignSelf: 'flex-start' },
  copyOtpText: { fontSize: 13 * fontScale, color: THEME.primary, fontWeight: '600', marginLeft: 6 },
  menuOverlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.3)', justifyContent: 'flex-start', alignItems: 'flex-end', paddingTop: 60, paddingRight: 16 },
  menuContent: { backgroundColor: THEME.surface, borderRadius: 12, paddingVertical: 8, minWidth: 200, ...SHADOWS.medium },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16 },
  menuItemText: { fontSize: 15 * fontScale, color: THEME.textPrimary, marginLeft: 12 },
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
  reorderModal: { backgroundColor: THEME.surface, borderRadius: 16, padding: 24, width: '90%', maxWidth: 360, maxHeight: '70%' },
  reorderList: { marginBottom: 16 },
  reorderItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: THEME.border },
  reorderItemLeft: { flexDirection: 'row', alignItems: 'center' },
  reorderItemText: { fontSize: 16 * fontScale, color: THEME.textPrimary, marginLeft: 12 },
  reorderArrows: { flexDirection: 'row' },
  arrowButton: { padding: 8, marginLeft: 4 },
  arrowButtonDisabled: { opacity: 0.3 },
  doneButton: { backgroundColor: THEME.primary, paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  doneButtonText: { color: THEME.textOnPrimary, fontSize: 16 * fontScale, fontWeight: '600' },
});
