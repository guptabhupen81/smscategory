import React from 'react';
import { View, Text, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSMS } from '../../contexts/SMSContext';

export default function OTPScreen() {
  const { messages, refreshMessages } = useSMS();
  const [refreshing, setRefreshing] = React.useState(false);

  const otpMessages = React.useMemo(() => 
    messages.filter(m => m.category === 'otp').sort((a, b) => b.date - a.date),
    [messages]
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshMessages();
    setRefreshing(false);
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return date.toLocaleDateString();
  };

  const getOTPExpiry = (timestamp: number) => {
    const expiryTime = timestamp + 24 * 60 * 60 * 1000;
    const now = Date.now();
    const remainingMs = expiryTime - now;

    if (remainingMs <= 0) return { text: 'Expired', expired: true };

    const remainingHours = Math.floor(remainingMs / 3600000);
    const remainingMins = Math.floor((remainingMs % 3600000) / 60000);

    if (remainingHours > 0) {
      return { text: `Expires in ${remainingHours}h ${remainingMins}m`, expired: false };
    }
    return { text: `Expires in ${remainingMins}m`, expired: false };
  };

  const renderMessage = ({ item }: { item: any }) => {
    const expiry = getOTPExpiry(item.date);
    
    return (
      <View style={[styles.messageCard, expiry.expired && styles.expiredCard]}>
        <View style={styles.header}>
          <Text style={styles.sender}>{item.displayAddress}</Text>
          <Text style={styles.date}>{formatDate(item.date)}</Text>
        </View>
        <Text style={styles.body}>{item.body}</Text>
        <View style={[styles.expiryBadge, expiry.expired && styles.expiredBadge]}>
          <MaterialIcons 
            name={expiry.expired ? 'timer-off' : 'timer'} 
            size={14} 
            color={expiry.expired ? '#FF3B30' : '#FF9500'} 
          />
          <Text style={[styles.expiryText, expiry.expired && styles.expiredText]}>
            {expiry.text}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={otpMessages}
        renderItem={renderMessage}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialIcons name="lock" size={64} color="#C7C7CC" />
            <Text style={styles.emptyText}>No OTP messages</Text>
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
  listContent: {
    padding: 16,
  },
  messageCard: {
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
  expiredCard: {
    opacity: 0.6,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sender: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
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
  },
  expiredBadge: {
    backgroundColor: '#FFE6E6',
  },
  expiryText: {
    fontSize: 12,
    color: '#FF9500',
    marginLeft: 4,
    fontWeight: '500',
  },
  expiredText: {
    color: '#FF3B30',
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
});
