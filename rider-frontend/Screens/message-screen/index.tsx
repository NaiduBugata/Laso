import { Logger } from '@/utilities/utilityFunctions';
import ErrorBoundary from '@/components/ErrorBoundary';
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { Colors } from "@/constants";
import { useToast } from "@/utilities";
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from '@/utils/scalingUtils';
import { useLocalization } from "@/utilities/LocalizationContext";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StyleSheet,
  TextInput,
  TouchableOpacity,
} from "react-native";
import { useSelector, useDispatch } from 'react-redux';
import { addMessage, markMessagesAsRead, setChatHistory, setChatLoading, setChatSending } from '@/redux/slice/chatSlice';
import { useAppTheme } from '@/hooks/useAppTheme';
import { getReq, postReq } from '@/config/apiService';
import { LASO_SIMULATION_MODE } from '@/src/services/simulation/runtime';

const MessageScreen = () => {
  const navigation = useNavigation();
  const route = useRoute<any>();
  const dispatch = useDispatch();
  const { translations } = useLocalization();
  const { colors } = useAppTheme();
  const { showToast } = useToast();
  const flatListRef = useRef<FlatList>(null);
  const { driverInfo, rideId } = route.params;
  const [message, setMessage] = useState("");
  const [suggestedMessages, setSuggestedMessages] = useState<string[]>([]);
  
  // Get chat state from Redux
  const chatState = useSelector((state: any) => state.chat);
  const messages = rideId ? chatState.messages[rideId] || [] : [];
  const isLoading = chatState.isLoading;
  const isSending = chatState.isSending;
  const chatError = chatState.error;

  // Debug Redux state (reduced logging)
  useEffect(() => {
    if (messages.length > 0) {
      Logger.log('💬 [MESSAGE_SCREEN] Chat loaded:', {
        rideId,
        messageCount: messages.length,
        isLoading,
        lastMessage: messages[messages.length - 1]?.message?.substring(0, 30)
      });
    }
  }, [messages.length, rideId]);

  // Updated predefined messages from user's perspective
  const predefinedMessages = [
    translations.whereAreYou || "Where are you?",
    translations.imWaiting || "I'm waiting at the pickup location",
    translations.willBeLate || "I'll be a few minutes late",
    translations.pleaseCall || "Please call me",
  ];

  // Load chat history and mark messages as read when entering the screen
  useEffect(() => {
    if (!rideId) {
      Logger.warn('💬 [MESSAGE_SCREEN] No rideId provided, cannot load chat history');
      return;
    }
    dispatch(markMessagesAsRead(rideId));
    if (LASO_SIMULATION_MODE) {
      dispatch(setChatLoading(false));
      return;
    }
    dispatch(setChatLoading(true));
    getReq({ url: `rides/${rideId}/messages` })
      .then((items: any[]) => {
        if (!Array.isArray(items)) return;
        const mapped = items.map((m) => ({
          messageId: String(m.id || m.clientMsgId || `${m.createdAt}-${Math.random()}`),
          senderId: String(m.senderId || ''),
          senderType: (m.senderRole === 'driver' ? 'driver' : 'user') as 'driver' | 'user',
          message: String(m.body || m.message || ''),
          timestamp: String(m.createdAt || new Date().toISOString()),
          rideId,
          isRead: true,
        }));
        dispatch(setChatHistory({ rideId, messages: mapped }));
      })
      .catch(() => {
        dispatch(setChatLoading(false));
      });
  }, [rideId, dispatch]);

  // Mark messages as read when new messages arrive
  useEffect(() => {
    if (messages.length > 0 && rideId) {
      dispatch(markMessagesAsRead(rideId));
    }
  }, [messages.length, rideId, dispatch]);

  // Auto-scroll to bottom when new messages arrive (instant, no animation)
  useEffect(() => {
    if (messages.length > 0) {
      // Instant scroll to bottom without animation for better UX
      setTimeout(() => {
        scrollToBottom(false); // No animation - instant scroll
      }, 10);
    }
  }, [messages.length]);

  const handleBackNavigation = () => {
    navigation.goBack();
  };

  const handleCallPress = async () => {
    if (LASO_SIMULATION_MODE || !rideId) {
      Alert.alert("Contact unavailable", "Phone contact is unavailable for this ride.");
      return;
    }
    try {
      const relay = await getReq({ url: `rides/${rideId}/call-relay` });
      if (relay?.available && relay?.relayNumber) {
        await Linking.openURL(`tel:${relay.relayNumber}`);
        return;
      }
      Alert.alert(
        "Masked Call Relay",
        relay?.message || "Direct voice relay is unavailable. Please message your driver here.",
      );
    } catch (err: any) {
      Alert.alert("Contact unavailable", err?.message || "Unable to reach call relay.");
    }
  };

  const scrollToBottom = useCallback((animated = false) => {
    if (flatListRef.current && messages.length > 0) {
      try {
        flatListRef.current.scrollToEnd({ animated });
      } catch (error) {
        // Fallback: try scrolling to the last message index
        try {
          flatListRef.current.scrollToIndex({ 
            index: messages.length - 1, 
            animated,
            viewPosition: 1 
          });
        } catch (fallbackError) {
          // Silent fallback failure
        }
      }
    }
  }, [messages.length]);

  const sendMessage = async (messageText: string) => {
    if (!rideId) {
      showToast("error", translations.noRideError || "No active ride found");
      return;
    }
    const trimmed = messageText.trim();
    if (!trimmed) return;

    if (LASO_SIMULATION_MODE) {
      const now = new Date().toISOString();
      dispatch(setChatSending(true));
      dispatch(addMessage({
        messageId: `local-user-${Date.now()}`,
        senderId: "local-rider",
        senderType: "user",
        message: trimmed,
        timestamp: now,
        rideId,
        isRead: true,
      }));
      dispatch(setChatSending(false));
      setSuggestedMessages([]);
      return;
    }

    const clientMsgId = `cli-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    dispatch(setChatSending(true));
    try {
      const saved = await postReq({
        url: `rides/${rideId}/messages`,
        data: { body: trimmed, clientMsgId },
      });
      dispatch(addMessage({
        messageId: String(saved?.id || clientMsgId),
        senderId: String(saved?.senderId || "me"),
        senderType: "user",
        message: String(saved?.body || trimmed),
        timestamp: String(saved?.createdAt || new Date().toISOString()),
        rideId,
        isRead: true,
      }));
      setSuggestedMessages([]);
    } catch (err: any) {
      showToast("error", err?.message || "Failed to send message.");
    } finally {
      dispatch(setChatSending(false));
    }
  };

  const handleMessageSend = () => {
    if (message.trim() !== "") {
      sendMessage(message);
      setMessage("");
      setSuggestedMessages([]);
    }
  };

  const handleMessageButtonPress = (text: string) => {
    sendMessage(text);
    setSuggestedMessages([]);
  };

  const renderItem = ({ item, index }) => {
    const messageTime = new Date(item.timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
    
    const isUserMessage = item.senderType === 'user';
    const isSystemMessage = item.senderType === 'system';

    return (
      <ThemedView
        key={item.messageId}
        style={[
          styles.messageBubble,
          isSystemMessage ? styles.systemMessageBubble :
          isUserMessage ? styles.userMessageBubble : styles.driverMessageBubble,
        ]}
      >
        <ThemedText
          style={[
            styles.messageText,
            isSystemMessage ? styles.systemMessageText :
            isUserMessage ? styles.userMessageText : styles.driverMessageText,
          ]}
          fontWeight="regular"
        >
          {item.message}
        </ThemedText>
        <ThemedText
          style={[
            styles.messageTime,
            isSystemMessage ? styles.systemMessageTime :
            isUserMessage ? styles.userMessageTime : styles.driverMessageTime,
          ]}
          fontWeight="regular"
        >
          {messageTime}
        </ThemedText>
      </ThemedView>
    );
  };

  return (
    <ErrorBoundary>
      <SafeAreaWrapper 
        scrollEnabled={false}
        contentContainerStyle={styles.contentContainer}
        backgroundColor={colors.background}
      >
        <KeyboardAvoidingView
          style={styles.keyboardAvoidingView}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
        >
          <ThemedView style={styles.container}>
            {/* Header Section */}
            <ThemedView style={styles.headerContainer}>
              <ThemedView style={styles.header}>
                {/* Back Button */}
                <TouchableOpacity
                  onPress={handleBackNavigation}
                  style={styles.backButton}
                >
                  <Ionicons name="arrow-back" size={24} color={colors.tokens.text.primary} />
                </TouchableOpacity>

                {/* Title (Driver Info) */}
                {driverInfo && (
                  <ThemedView style={styles.driverInfo}>
                    <ThemedText style={styles.driverName} fontWeight="semibold">{driverInfo.name}</ThemedText>
                    <ThemedText style={styles.vehicleNumber} fontWeight="regular">
                      {driverInfo.vehicleNumber}
                    </ThemedText>
                  </ThemedView>
                )}

                {/* Call Icon */}
                <TouchableOpacity
                  onPress={handleCallPress}
                  style={styles.callButton}
                >
                  <Ionicons name="call" size={24} color={colors.tokens.text.primary} />
                </TouchableOpacity>
              </ThemedView>
            </ThemedView>
            {/* Messages Container */}
            <ThemedView style={styles.messagesContainer} key={`messages-${messages.length}`}>
              {isLoading ? (
                <ThemedView style={styles.loadingContainer}>
                  <ThemedText style={styles.loadingText} fontWeight="regular">{translations.loadingMessages || "Loading messages..."}</ThemedText>
                </ThemedView>
              ) : messages.length === 0 ? (
                <ThemedView style={styles.emptyContainer}>
                  <ThemedText style={styles.emptyText} fontWeight="regular">{translations.noMessages || "No messages yet. Start a conversation!"}</ThemedText>
                </ThemedView>
              ) : (
                <FlatList
                  ref={flatListRef}
                  data={messages}
                  keyExtractor={(item) => item.messageId}
                  renderItem={renderItem}
                  contentContainerStyle={styles.flatListContent}
                  onLayout={() => {
                    // Initial load - instantly appear at bottom
                    if (messages.length > 0) {
                      setTimeout(() => scrollToBottom(false), 10);
                    }
                  }}
                  onContentSizeChange={(w, h) => {
                    // New content - instantly appear at bottom without scrolling effect
                    if (flatListRef.current && messages.length > 0) {
                      scrollToBottom(false); // Instant, no animation
                    }
                  }}
                  showsVerticalScrollIndicator={true}
                  scrollEnabled={true}
                  scrollsToTop={false}
                  initialNumToRender={20}
                  maxToRenderPerBatch={10}
                  windowSize={10}
                  style={{ flex: 1 }}
                  extraData={messages.length} // Force re-render when messages change
                />
              )}
            </ThemedView>

            {/* Input and Suggested Messages Section */}
            <ThemedView style={styles.inputContainer}>
              <ThemedView style={styles.inputRow}>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.tokens.background.surface,
                      borderColor: colors.tokens.border.control,
                      color: colors.tokens.text.primary,
                    },
                  ]}
                  value={message}
                  onChangeText={setMessage}
                  placeholder={translations.typeMessage || "Type a message..."}
                  placeholderTextColor={colors.tokens.text.secondary}
                  onSubmitEditing={handleMessageSend}
                  returnKeyType="send"
                  editable={!isSending}
                />
                
                <TouchableOpacity
                  style={[
                    styles.sendButton,
                    (isSending || message.trim() === '') && styles.sendButtonDisabled,
                    {
                      backgroundColor: isSending || message.trim() === ''
                        ? colors.tokens.disabled.background
                        : colors.tokens.action.primary,
                      borderRadius: colors.tokens.radius.control,
                    },
                  ]}
                  onPress={handleMessageSend}
                  disabled={isSending || message.trim() === ''}
                >
                  <Ionicons
                    name="send"
                    size={20}
                    color={isSending || message.trim() === ''
                      ? colors.tokens.disabled.foreground
                      : colors.tokens.action.onPrimary}
                  />
                </TouchableOpacity>
              </ThemedView>

              {/* Predefined Messages */}
              {suggestedMessages.length === 0 && (
                <ThemedView style={styles.suggestedMessagesContainer}>
                  {predefinedMessages.map((msg, index) => (
                    <TouchableOpacity
                      key={index}
                      style={[
                        styles.suggestedMessageButton,
                        {
                          backgroundColor: colors.tokens.background.subtle,
                          borderRadius: colors.tokens.radius.control,
                        },
                      ]}
                      onPress={() => handleMessageButtonPress(msg)}
                      activeOpacity={0.7}
                    >
                      <ThemedText style={styles.suggestedMessageText} fontWeight="regular">{msg}</ThemedText>
                    </TouchableOpacity>
                  ))}
                </ThemedView>
              )}
            </ThemedView>
          </ThemedView>
        </KeyboardAvoidingView>
      </SafeAreaWrapper>
    </ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  contentContainer: {
    flexGrow: 1,
    height: '100%',
  },
  keyboardAvoidingView: {
    flex: 1,
    height: '100%',
  },
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
    height: '100%',
  },
  headerContainer: {
    backgroundColor: Colors.light.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.gray,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: ResponsiveSpacing.medium,
  },
  backButton: {
    padding: ResponsiveSpacing.small,
  },
  driverInfo: {
    flex: 1,
    alignItems: "center",
  },
  driverName: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
    color: Colors.light.primary,
  },
  vehicleNumber: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.text,
  },
  callButton: {
    padding: ResponsiveSpacing.small,
  },
  messagesContainer: {
    flex: 1,
    backgroundColor: Colors.light.background,
    position: 'relative',
  },
  flatListContent: {
    padding: ResponsiveSpacing.medium,
  },
  messageContainer: {
    maxWidth: "80%",
    marginVertical: ResponsiveSpacing.small,
    padding: ResponsiveSpacing.small,
    borderRadius: normalizeWidth(10),
  },
  messageBubble: {
    maxWidth: "80%",
    marginVertical: ResponsiveSpacing.small,
    padding: ResponsiveSpacing.small,
    borderRadius: normalizeWidth(10),
  },
  userMessageBubble: {
    alignSelf: "flex-end",
    backgroundColor: Colors.light.primary,
  },
  driverMessageBubble: {
    alignSelf: "flex-start",
    backgroundColor: Colors.light.gray,
  },
  userMessage: {
    alignSelf: "flex-end",
    backgroundColor: Colors.light.primary,
  },
  driverMessage: {
    alignSelf: "flex-start",
    backgroundColor: Colors.light.white,
  },
  userMessageText: {
    color: Colors.light.white,
  },
  driverMessageText: {
    color: Colors.light.text,
  },
  userMessageTime: {
    color: Colors.light.white,
    opacity: 0.8,
  },
  driverMessageTime: {
    color: Colors.light.text,
    opacity: 0.7,
  },
  messageText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.white,
  },
  messageTime: {
    fontSize: ResponsiveFontSizes.tiny,
    color: Colors.light.white,
    alignSelf: "flex-end",
    marginTop: ResponsiveSpacing.small,
  },
  inputContainer: {
    backgroundColor: Colors.light.white,
    borderTopWidth: 1,
    borderTopColor: Colors.light.gray,
    padding: ResponsiveSpacing.small,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    flex: 1,
    backgroundColor: Colors.light.background,
    borderRadius: normalizeWidth(20),
    paddingHorizontal: ResponsiveSpacing.medium,
    paddingVertical: ResponsiveSpacing.small,
    marginRight: ResponsiveSpacing.small,
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.text,
  },

  sendButton: {
    backgroundColor: Colors.light.primary,
    borderRadius: normalizeWidth(20),
    width: normalizeWidth(40),
    height: normalizeWidth(40),
    justifyContent: "center",
    alignItems: "center",
  },
  sendButtonDisabled: {
    backgroundColor: Colors.light.gray,
  },
  systemMessageBubble: {
    alignSelf: "center",
    backgroundColor: Colors.light.gray,
  },
  systemMessageText: {
    color: Colors.light.text,
  },
  systemMessageTime: {
    color: Colors.light.text,
    opacity: 0.7,
  },
  chatDisabledText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.text,
    textAlign: "center",
    marginTop: ResponsiveSpacing.small,
  },
  suggestedMessagesContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: ResponsiveSpacing.small,
    gap: ResponsiveSpacing.small,
  },
  suggestedMessageButton: {
    backgroundColor: Colors.light.gray,
    paddingHorizontal: ResponsiveSpacing.small,
    paddingVertical: ResponsiveSpacing.tiny,
    borderRadius: normalizeWidth(16),
  },
  suggestedMessageText: {
    fontSize: ResponsiveFontSizes.tiny,
    color: Colors.light.text,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: ResponsiveSpacing.large,
  },
  emptyText: {
    fontSize: ResponsiveFontSizes.small,
    color: Colors.light.secondary_gray,
    textAlign: "center",
  },
});

export default MessageScreen;
