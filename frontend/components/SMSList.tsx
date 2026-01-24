import React, { useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
  Alert,
  RefreshControl,
  Platform,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SMSMessage, useSMS } from '../contexts/SMSContext';

interface SMSListProps {
  category?: string;
}

export default function SMSList({ category }: SMSListProps) {
  const { messages, moveMessage, refreshMessages, loading } = useSMS();
  const [selectedMessage, setSelectedMessage] = useState<SMSMessage | null>(null);
  const [moveModalVisible, setMoveModalVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshMessages();
    setRefreshing(false);
  };

  const categories = [
    { id: 'otp', name: 'OTP', icon: 'lock' },
    { id: 'transact', name: 'Transact', icon: 'account-balance-wallet' },
    { id: 'promo', name: 'Promo', icon: 'local-offer' },
    { id: 'personal', name: 'Personal', icon: 'person' },
    { id: 'others', name: 'Others', icon: 'more-horiz' },
  ];

  // Filter messages by category
  const filteredMessages = category
    ? messages.filter(m => m.category === category)
    : messages;

  // Sort by date (newest first)
  const sortedMessages = [...filteredMessages].sort((a, b) => b.date - a.date);

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const getOTPExpiry = (timestamp: number) => {
    const expiryTime = timestamp + 24 * 60 * 60 * 1000; // 24 hours
    const now = Date.now();
    const remainingMs = expiryTime - now;

    if (remainingMs <= 0) return 'Expired';

    const remainingHours = Math.floor(remainingMs / 3600000);
    const remainingMins = Math.floor((remainingMs % 3600000) / 60000);

    if (remainingHours > 0) {
      return `Expires in ${remainingHours}h ${remainingMins}m`;
    }
    return `Expires in ${remainingMins}m`;
  };

  const handleLongPress = (message: SMSMessage) => {
    setSelectedMessage(message);
    setMoveModalVisible(true);
  };

  const handleMoveMessage = async (newCategory: string) => {
    if (selectedMessage) {
      await moveMessage(selectedMessage.id, newCategory);
      setMoveModalVisible(false);
      setSelectedMessage(null);
    }
  };

  const renderMessage = ({ item }: { item: SMSMessage }) => {
    const isOTP = item.category === 'otp';
    const expiryText = isOTP ? getOTPExpiry(item.date) : null;
    const isExpired = isOTP && expiryText === 'Expired';

    return (
      <TouchableOpacity
        style={[styles.messageItem, isExpired && styles.expiredMessage]}
        onLongPress={() => handleLongPress(item)}
        delayLongPress={500}
      >
        <View style={styles.messageHeader}>
          <Text style={styles.sender} numberOfLines={1}>
            {item.displayAddress}
          </Text>
          <Text style={styles.date}>{formatDate(item.date)}</Text>
        </View>
        <Text style={styles.body} numberOfLines={2}>
          {item.body}
        </Text>
        {isOTP && expiryText && (
          <View style={[styles.expiryBadge, isExpired && styles.expiredBadge]}>
            <MaterialIcons
              name={isExpired ? 'timer-off' : 'timer'}
              size={12}
              color={isExpired ? '#FF3B30' : '#FF9500'}
            />
            <Text style={[styles.expiryText, isExpired && styles.expiredText]}>
              {expiryText}
            </Text>
          </View>
        )}
        <View style={styles.categoryBadge}>
          <Text style={styles.categoryText}>{item.category.toUpperCase()}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={sortedMessages}
        renderItem={renderMessage}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#007AFF"
            colors={['#007AFF']}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialIcons name="inbox" size={64} color="#C7C7CC" />
            <Text style={styles.emptyText}>No messages in this category</Text>
            <Text style={styles.emptySubText}>Pull down to refresh</Text>
          </View>
        }
      />

      <Modal
        visible={moveModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setMoveModalVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setMoveModalVisible(false)}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Move message to:</Text>
            {categories
              .filter(cat => cat.id !== selectedMessage?.category)
              .map(cat => (
                <TouchableOpacity
                  key={cat.id}
                  style={styles.categoryOption}
                  onPress={() => handleMoveMessage(cat.id)}
                >
                  <MaterialIcons name={cat.icon as any} size={24} color="#007AFF" />
                  <Text style={styles.categoryOptionText}>{cat.name}</Text>
                </TouchableOpacity>
              ))}
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setMoveModalVisible(false)}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  listContent: {
    padding: 16,
  },
  messageItem: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  expiredMessage: {
    opacity: 0.6,
  },
  messageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sender: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
    flex: 1,
    marginRight: 8,
  },
  date: {
    fontSize: 12,
    color: '#8E8E93',
  },
  body: {
    fontSize: 14,
    color: '#3C3C43',
    lineHeight: 20,
    marginBottom: 8,
  },
  expiryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF9E6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  expiredBadge: {
    backgroundColor: '#FFE6E6',
  },
  expiryText: {
    fontSize: 11,
    color: '#FF9500',
    marginLeft: 4,
    fontWeight: '500',
  },
  expiredText: {
    color: '#FF3B30',
  },
  categoryBadge: {
    position: 'absolute',
    top: 16,
    right: 16,
    backgroundColor: '#007AFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  categoryText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
  },
  emptyText: {
    fontSize: 16,
    color: '#8E8E93',
    marginTop: 16,
  },
  emptySubText: {
    fontSize: 14,
    color: '#C7C7CC',
    marginTop: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    paddingBottom: 40,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000000',
    marginBottom: 20,
    textAlign: 'center',
  },
  categoryOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    marginBottom: 12,
  },
  categoryOptionText: {
    fontSize: 16,
    color: '#000000',
    marginLeft: 16,
    fontWeight: '500',
  },
  cancelButton: {
    backgroundColor: '#FF3B30',
    paddingVertical: 16,
    borderRadius: 12,
    marginTop: 8,
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#FFFFFF',
    textAlign: 'center',
    fontWeight: '600',
  },
});
