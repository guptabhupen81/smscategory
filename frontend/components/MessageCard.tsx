import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  PixelRatio,
  Modal,
  TouchableWithoutFeedback,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { THEME, SHADOWS } from '../constants/theme';
import { SMSMessage, useSMS } from '../contexts/SMSContext';

const fontScale = PixelRatio.getFontScale();

interface MessageCardProps {
  message: SMSMessage;
  showCopyButton?: boolean;
  onPress?: () => void;
}

export default function MessageCard({ message, showCopyButton, onPress }: MessageCardProps) {
  const { moveMessage, deleteMessages, replyToMessage, copyToClipboard, toggleMessageSelection, selectedMessages } = useSMS();
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [showCategoryMenu, setShowCategoryMenu] = useState(false);

  const isSelected = selectedMessages.includes(message.id);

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
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const getCategoryColor = (category: string) => {
    return THEME.categories[category as keyof typeof THEME.categories] || THEME.categories.others;
  };

  const extractOTP = (body: string): string | null => {
    const otpMatch = body.match(/\b(\d{4,8})\b/);
    return otpMatch ? otpMatch[1] : null;
  };

  const handleLongPress = () => {
    setShowActionMenu(true);
  };

  const handleChangeCategory = () => {
    setShowActionMenu(false);
    setShowCategoryMenu(true);
  };

  const handleSelectCategory = async (category: string) => {
    setShowCategoryMenu(false);
    await moveMessage(message.id, category);
  };

  const handleDelete = async () => {
    setShowActionMenu(false);
    await deleteMessages([message.id]);
  };

  const handleReply = () => {
    setShowActionMenu(false);
    replyToMessage(message.address, '');
  };

  const handleCopyOTP = () => {
    const otp = extractOTP(message.body);
    if (otp) {
      copyToClipboard(otp);
    }
  };

  const otp = message.category === 'otp' ? extractOTP(message.body) : null;
  const isPersonal = message.category === 'personal';

  return (
    <>
      <TouchableOpacity
        style={[
          styles.card,
          isSelected && styles.selectedCard,
        ]}
        onPress={onPress || (() => toggleMessageSelection(message.id))}
        onLongPress={handleLongPress}
        delayLongPress={500}
        activeOpacity={0.7}
      >
        <View style={styles.header}>
          <View style={[styles.categoryDot, { backgroundColor: getCategoryColor(message.category) }]} />
          <Text style={styles.sender} numberOfLines={1}>{message.displayAddress}</Text>
          <Text style={styles.date}>{formatDate(message.date)}</Text>
        </View>
        
        <Text style={styles.body} numberOfLines={3}>{message.body}</Text>
        
        <View style={styles.footer}>
          {otp && showCopyButton && (
            <TouchableOpacity style={styles.copyButton} onPress={handleCopyOTP}>
              <MaterialIcons name="content-copy" size={16} color={THEME.primary} />
              <Text style={styles.copyButtonText}>Copy OTP: {otp}</Text>
            </TouchableOpacity>
          )}
          
          {isPersonal && (
            <TouchableOpacity style={styles.replyButton} onPress={handleReply}>
              <MaterialIcons name="reply" size={16} color={THEME.primary} />
              <Text style={styles.replyButtonText}>Reply</Text>
            </TouchableOpacity>
          )}

          {isSelected && (
            <View style={styles.selectedBadge}>
              <MaterialIcons name="check-circle" size={20} color={THEME.primary} />
            </View>
          )}
        </View>
      </TouchableOpacity>

      {/* Action Menu Modal */}
      <Modal
        visible={showActionMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowActionMenu(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowActionMenu(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.actionMenu}>
              <Text style={styles.menuTitle}>Message Actions</Text>
              
              <TouchableOpacity style={styles.menuItem} onPress={handleChangeCategory}>
                <MaterialIcons name="category" size={24} color={THEME.primary} />
                <Text style={styles.menuItemText}>Change Category</Text>
              </TouchableOpacity>

              {isPersonal && (
                <TouchableOpacity style={styles.menuItem} onPress={handleReply}>
                  <MaterialIcons name="reply" size={24} color={THEME.primary} />
                  <Text style={styles.menuItemText}>Reply</Text>
                </TouchableOpacity>
              )}
              
              <TouchableOpacity style={styles.menuItem} onPress={() => copyToClipboard(message.body)}>
                <MaterialIcons name="content-copy" size={24} color={THEME.primary} />
                <Text style={styles.menuItemText}>Copy Message</Text>
              </TouchableOpacity>
              
              <TouchableOpacity style={[styles.menuItem, styles.deleteItem]} onPress={handleDelete}>
                <MaterialIcons name="delete" size={24} color={THEME.error} />
                <Text style={[styles.menuItemText, { color: THEME.error }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Category Selection Modal */}
      <Modal
        visible={showCategoryMenu}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCategoryMenu(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowCategoryMenu(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.categoryMenu}>
              <Text style={styles.menuTitle}>Move to Category</Text>
              
              {['otp', 'transact', 'promo', 'personal', 'others'].map(cat => (
                <TouchableOpacity
                  key={cat}
                  style={[
                    styles.categoryItem,
                    message.category === cat && styles.currentCategory,
                  ]}
                  onPress={() => handleSelectCategory(cat)}
                >
                  <View style={[styles.categoryDot, { backgroundColor: getCategoryColor(cat) }]} />
                  <Text style={styles.categoryItemText}>{cat.toUpperCase()}</Text>
                  {message.category === cat && (
                    <MaterialIcons name="check" size={20} color={THEME.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    ...SHADOWS.small,
  },
  selectedCard: {
    borderWidth: 2,
    borderColor: THEME.primary,
    backgroundColor: THEME.primaryLight + '10',
  },
  header: {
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
  sender: {
    flex: 1,
    fontSize: 15 * fontScale,
    fontWeight: '600',
    color: THEME.textPrimary,
  },
  date: {
    fontSize: 12 * fontScale,
    color: THEME.textLight,
  },
  body: {
    fontSize: 14 * fontScale,
    color: THEME.textSecondary,
    lineHeight: 20,
    marginBottom: 8,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    flexWrap: 'wrap',
    gap: 8,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.primaryLight + '20',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  copyButtonText: {
    fontSize: 12 * fontScale,
    color: THEME.primary,
    fontWeight: '600',
    marginLeft: 4,
  },
  replyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.primaryLight + '20',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  replyButtonText: {
    fontSize: 12 * fontScale,
    color: THEME.primary,
    fontWeight: '600',
    marginLeft: 4,
  },
  selectedBadge: {
    marginLeft: 'auto',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionMenu: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 20,
    width: '85%',
    maxWidth: 320,
  },
  menuTitle: {
    fontSize: 18 * fontScale,
    fontWeight: '700',
    color: THEME.textPrimary,
    marginBottom: 16,
    textAlign: 'center',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  menuItemText: {
    fontSize: 15 * fontScale,
    color: THEME.textPrimary,
    marginLeft: 12,
  },
  deleteItem: {
    borderBottomWidth: 0,
  },
  categoryMenu: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    padding: 20,
    width: '85%',
    maxWidth: 320,
  },
  categoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  categoryItemText: {
    flex: 1,
    fontSize: 15 * fontScale,
    color: THEME.textPrimary,
    marginLeft: 12,
  },
  currentCategory: {
    backgroundColor: THEME.primaryLight + '10',
    marginHorizontal: -20,
    paddingHorizontal: 20,
  },
});
