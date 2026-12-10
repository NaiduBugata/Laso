import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Logger } from '@/utilities/utilityFunctions';

interface ChatMessage {
  messageId: string;
  senderId: string;
  senderType: 'user' | 'driver' | 'system';
  message: string;
  timestamp: string;
  rideId: string;
  isRead?: boolean;
}

interface ChatState {
  messages: Record<string, ChatMessage[]>; // Keyed by rideId
  unreadCount: Record<string, number>; // Keyed by rideId
  isLoading: boolean;
  isSending: boolean;
  error: string | null;
  lastMessageTimestamp: Record<string, string>; // Keyed by rideId
}

const initialState: ChatState = {
  messages: {},
  unreadCount: {},
  isLoading: false,
  isSending: false,
  error: null,
  lastMessageTimestamp: {},
};

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    // Set entire chat history for a ride
    setChatHistory: (state, action: PayloadAction<{ rideId: string; messages: ChatMessage[] }>) => {
      const { rideId, messages } = action.payload;
      state.messages[rideId] = messages;
      state.isLoading = false;
      state.error = null;
      
      // Update last message timestamp
      if (messages.length > 0) {
        const lastMessage = messages[messages.length - 1];
        state.lastMessageTimestamp[rideId] = lastMessage.timestamp;
      }
      
      Logger.log('📱 Chat history set for ride:', rideId, 'Messages:', messages.length);
    },
    
    // Add a new message to the chat
    addMessage: (state, action: PayloadAction<ChatMessage>) => {
      const message = action.payload;
      const { rideId } = message;
      
      if (!state.messages[rideId]) {
        state.messages[rideId] = [];
      }
      
      // Avoid duplicate messages
      const exists = state.messages[rideId].some(m => m.messageId === message.messageId);
      if (!exists) {
        state.messages[rideId].push(message);
        state.lastMessageTimestamp[rideId] = message.timestamp;
        
        // Increment unread count if message is from driver
        if (message.senderType === 'driver' && !message.isRead) {
          state.unreadCount[rideId] = (state.unreadCount[rideId] || 0) + 1;
        }
        
        Logger.log('💬 New message added:', message.senderType, 'for ride:', rideId);
      }
    },
    
    // Mark messages as read for a ride
    markMessagesAsRead: (state, action: PayloadAction<string>) => {
      const rideId = action.payload;
      
      if (state.messages[rideId]) {
        state.messages[rideId] = state.messages[rideId].map(msg => ({
          ...msg,
          isRead: true
        }));
      }
      
      state.unreadCount[rideId] = 0;
      Logger.log('✅ Messages marked as read for ride:', rideId);
    },
    
    // Set loading state
    setChatLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    
    // Set sending state
    setChatSending: (state, action: PayloadAction<boolean>) => {
      state.isSending = action.payload;
    },
    
    // Set error state
    setChatError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
    
    // Clear chat for a specific ride
    clearChatForRide: (state, action: PayloadAction<string>) => {
      const rideId = action.payload;
      delete state.messages[rideId];
      delete state.unreadCount[rideId];
      delete state.lastMessageTimestamp[rideId];
      Logger.log('🗑️ Chat cleared for ride:', rideId);
    },
    
    // Reset entire chat state
    resetChatState: (state) => {
      return initialState;
    },
  },
});

export const {
  setChatHistory,
  addMessage,
  markMessagesAsRead,
  setChatLoading,
  setChatSending,
  setChatError,
  clearChatForRide,
  resetChatState,
} = chatSlice.actions;

export default chatSlice.reducer; 