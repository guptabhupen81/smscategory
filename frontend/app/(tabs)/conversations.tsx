import React from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSMS } from '../../contexts/SMSContext';
import { useRouter } from 'expo-router';

export default function ConversationsScreen() {
  const { messages, loading } = useSMS();
  const router = useRouter();

  // Group messages by sender
  const conversations = React.useMemo(() => {
    const grouped = new Map<string, any>();
    
    messages.forEach(msg => {
      const sender = msg.displayAddress;
      if (!grouped.has(sender)) {
        grouped.set(sender, {
          sender: msg.displayAddress,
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
  }, [messages]);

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
    switch (category) {
      case 'otp': return '#FF9500';
      case 'transact': return '#34C759';
      case 'promo': return '#FF3B30';
      case 'personal': return '#007AFF';
      default: return '#8E8E93';
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'otp': return 'lock';
      case 'transact': return 'account-balance-wallet';
      case 'promo': return 'local-offer';
      case 'personal': return 'person';
      default: return 'inbox';
    }
  };

  const renderConversation = ({ item }: { item: any }) => (
    <TouchableOpacity 
      style={styles.conversationItem}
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
  );

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.loadingText}>Loading messages...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={conversations}
        renderItem={renderConversation}
        keyExtractor={item => item.sender}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialIcons name="chat-bubble-outline" size={64} color="#C7C7CC" />
            <Text style={styles.emptyText}>No conversations yet</Text>
            <Text style={styles.emptySubText}>Messages will appear here</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F2F2F7',
  },
  loadingText: {
    fontSize: 16,
    color: '#8E8E93',
  },
  listContent: {
    flexGrow: 1,
  },
  conversationItem: {
    flexDirection: 'row',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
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
    fontSize: 17,
    fontWeight: '600',
    color: '#000000',
    flex: 1,
    marginRight: 8,
  },
  timestamp: {
    fontSize: 14,
    color: '#8E8E93',
  },
  messagePreview: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lastMessage: {
    fontSize: 15,
    color: '#3C3C43',
    flex: 1,
    lineHeight: 20,
  },
  badge: {
    backgroundColor: '#007AFF',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginLeft: 8,
    minWidth: 24,
    alignItems: 'center',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 100,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#8E8E93',
    marginTop: 16,
  },
  emptySubText: {
    fontSize: 14,
    color: '#C7C7CC',
    marginTop: 8,
  },
});
