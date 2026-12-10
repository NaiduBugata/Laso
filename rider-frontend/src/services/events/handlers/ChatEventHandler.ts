/**
 * ChatEventHandler - Handles all chat-related socket events
 * 
 * This handler processes:
 * - Incoming chat messages from drivers
 * - Chat history responses
 * - Chat send confirmations
 * - Integration with Redux state
 */

import { EventHandler, ProcessedEvent } from '../../../types/socket/SocketTypes';
import { Logger } from '../../../../utilities/utilityFunctions';
import { store } from '../../../../redux/store';
import { 
  addMessage, 
  setChatHistory, 
  setChatLoading,
  setChatError,
  setChatSending
} from '../../../../redux/slice/chatSlice';
import { SOCKET_EVENTS } from '../../socket/SocketConfig';
import { SocketService } from '../../socket/SocketService';

// Chat message interfaces based on API documentation
interface ReceiveChatMessageData {
  success: boolean;
  data?: {
    senderId: string;
    senderType: 'driver' | 'user';
    message: string;
    timestamp: string;
  };
}

interface ChatHistoryData {
  success: boolean;
  data?: Array<{
    senderId: string;
    senderType: 'driver' | 'user';
    message: string;
    timestamp: string;
  }>;
}

interface SendChatMessagePayload {
  rideId: string;
  message: string;
}

export class ChatEventHandler {
  private static instance: ChatEventHandler | null = null;
  private recentMessages: Set<string> = new Set(); // Cache for recent message hashes
  private cleanupInterval: NodeJS.Timeout | null = null;

  private constructor() {
    Logger.log('💬 ChatEventHandler initialized');
    // Cleanup cache every 10 seconds to prevent memory leaks
    this.cleanupInterval = setInterval(() => {
      this.recentMessages.clear();
    }, 10000);
  }

  public static getInstance(): ChatEventHandler {
    if (!ChatEventHandler.instance) {
      ChatEventHandler.instance = new ChatEventHandler();
    }
    return ChatEventHandler.instance;
  }

  /**
   * Main event handler
   */
  public handle: EventHandler = async (event: ProcessedEvent<any>) => {
    try {
      Logger.log('💬 [CHAT_HANDLER] Processing chat event:', {
        type: event.type,
        hasData: !!event.data,
        dataType: typeof event.data,
        isArray: Array.isArray(event.data),
        dataPreview: JSON.stringify(event.data).substring(0, 200),
        timestamp: event.context?.timestamp
      });

      switch (event.type) {
        case SOCKET_EVENTS.RECEIVE_CHAT_MESSAGE:
          Logger.log('💬 [CHAT_HANDLER] Routing to handleReceiveChatMessage');
          await this.handleReceiveChatMessage(event.data as ReceiveChatMessageData);
          break;

        case SOCKET_EVENTS.GET_CHAT_HISTORY:
          Logger.log('💬 [CHAT_HANDLER] Routing to handleChatHistory');
          await this.handleChatHistory(event.data as ChatHistoryData);
          break;

        default:
          Logger.warn('💬 Unhandled chat event type:', event.type);
      }

    } catch (error) {
      Logger.error('❌ Error in ChatEventHandler:', { 
        event: event.type, 
        error 
      });
    }
  };

  /**
   * Handle incoming chat messages from driver
   */
  private async handleReceiveChatMessage(data: any): Promise<void> {
    try {
      Logger.log('💬 [RECEIVE_MESSAGE] Data received:', {
        data,
        dataType: typeof data,
        hasId: !!data?.id,
        hasType: data?.type,
        hasSuccess: data?.success,
        hasData: data?.data,
        isProcessedEvent: !!(data?.id && data?.type && data?.context)
      });

      let messageData: any = null;
      let socketResponse: any = null;
      
      // Handle both cases: ProcessedEvent or direct socket response
      if (data?.id && data?.type && data?.context) {
        // Case 1: Full ProcessedEvent - extract socket response
        socketResponse = data.data;
        Logger.log('💬 [RECEIVE_MESSAGE] Detected ProcessedEvent, extracting socket response');
      } else if (data?.success !== undefined) {
        // Case 2: Direct socket response
        socketResponse = data;
        Logger.log('💬 [RECEIVE_MESSAGE] Detected direct socket response');
      }

      // Now extract message from socket response: {success: true, data: {message}}
      if (socketResponse?.success === true && socketResponse?.data) {
        const messageObj = socketResponse.data;
        if (messageObj.senderId && messageObj.senderType && messageObj.message) {
          messageData = messageObj;
          Logger.log('✅ [RECEIVE_MESSAGE] Successfully extracted message data');
        } else {
          Logger.error('💬 [RECEIVE_MESSAGE] Message object missing required fields:', {
            hasId: !!messageObj.senderId,
            hasType: !!messageObj.senderType,
            hasMessage: !!messageObj.message,
            messageObj
          });
        }
      } else {
        Logger.error('💬 [RECEIVE_MESSAGE] Invalid socket response structure:', {
          socketResponse,
          hasSuccess: socketResponse?.success,
          hasData: !!socketResponse?.data
        });
      }

      Logger.log('💬 [RECEIVE_MESSAGE] Final processing result:', {
        hasMessageData: !!messageData,
        messageData,
        messagePreview: messageData ? `${messageData.senderType}: ${messageData.message}` : 'NONE'
      });

      if (messageData) {
        const currentState = store.getState();
        const activeRide = (currentState as any).rides?.activeRide;
        
        Logger.log('💬 [RECEIVE_MESSAGE] Active ride check:', {
          hasActiveRide: !!activeRide,
          activeRideId: activeRide?._id
        });
        
        if (!activeRide || !activeRide._id) {
          Logger.warn('💬 [RECEIVE_MESSAGE] No active ride found for incoming message');
          return;
        }

        // Create message hash for robust duplicate detection (2-second window)
        const messageHash = `${messageData.senderId}_${messageData.senderType}_${messageData.message}_${Math.floor(new Date(messageData.timestamp).getTime() / 2000)}`;
        
        // Check for recent duplicates using hash cache
        if (this.recentMessages.has(messageHash)) {
          Logger.log('💬 [RECEIVE_MESSAGE] Duplicate message detected via hash cache, skipping:', {
            message: messageData.message.substring(0, 50),
            senderType: messageData.senderType,
            messageHash: messageHash.substring(0, 50)
          });
          return;
        }

        // Also check Redux store for exact duplicates (within 5 seconds)
        const existingMessages = (currentState as any).chat?.messages?.[activeRide._id] || [];
        const reduxDuplicate = existingMessages.some((msg: any) => 
          msg.message === messageData.message &&
          msg.senderId === messageData.senderId &&
          msg.senderType === messageData.senderType &&
          Math.abs(new Date(msg.timestamp).getTime() - new Date(messageData.timestamp).getTime()) < 5000 // Within 5 seconds
        );

        if (reduxDuplicate) {
          Logger.log('💬 [RECEIVE_MESSAGE] Duplicate message detected in Redux store, skipping:', {
            message: messageData.message.substring(0, 50),
            senderType: messageData.senderType
          });
          // Add to cache to prevent future processing
          this.recentMessages.add(messageHash);
          return;
        }

        // Add to cache to prevent future duplicates
        this.recentMessages.add(messageHash);

        // Create message object for Redux using messageData
        const chatMessage = {
          messageId: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          senderId: messageData.senderId,
          senderType: messageData.senderType,
          message: messageData.message,
          timestamp: messageData.timestamp,
          rideId: activeRide._id,
          isRead: false
        };

        Logger.log('💬 [RECEIVE_MESSAGE] Adding new unique message:', chatMessage);

        // Add message to Redux
        store.dispatch(addMessage(chatMessage));
        
        // Verify Redux state after dispatch
        const updatedState = store.getState();
        const chatStateAfter = (updatedState as any).chat;
        Logger.log('💬 [RECEIVE_MESSAGE] Redux state after adding message:', {
          rideId: activeRide._id,
          messagesInRedux: chatStateAfter?.messages?.[activeRide._id]?.length || 0,
          lastMessage: chatStateAfter?.messages?.[activeRide._id]?.slice(-1)[0]
        });
        
        Logger.log('✅ [RECEIVE_MESSAGE] Chat message successfully added to Redux');

        // TODO: Show notification if app is in background
      } else {
        Logger.error('💬 [RECEIVE_MESSAGE] No valid message data found:', {
          inputData: data,
          messageData: messageData,
          hasMessageData: !!messageData
        });
      }

    } catch (error) {
      Logger.error('❌ [RECEIVE_MESSAGE] Error handling received chat message:', error);
    }
  }

  /**
   * Handle chat history response
   */
  private async handleChatHistory(data: any): Promise<void> {
    try {
      Logger.log('💬 [CHAT_HISTORY] Data received:', {
        data,
        dataType: typeof data,
        isArray: Array.isArray(data),
        hasId: !!data?.id,
        hasType: data?.type,
        hasSuccess: data?.success,
        hasData: data?.data,
        isProcessedEvent: !!(data?.id && data?.type && data?.context)
      });

      let socketResponse: any = null;
      
      // Handle both cases: ProcessedEvent or direct socket response
      if (data?.id && data?.type && data?.context) {
        // Case 1: Full ProcessedEvent - extract socket response
        socketResponse = data.data;
        Logger.log('💬 [CHAT_HISTORY] Detected ProcessedEvent, extracting socket response');
      } else if (data?.success !== undefined) {
        // Case 2: Direct socket response
        socketResponse = data;
        Logger.log('💬 [CHAT_HISTORY] Detected direct socket response');
      } else if (Array.isArray(data) && data.length > 0) {
        // Case 3: Array wrapper (legacy)
        socketResponse = data[0];
        Logger.log('💬 [CHAT_HISTORY] Detected array wrapper');
      }

      Logger.log('💬 [CHAT_HISTORY] Final socket response:', {
        socketResponse,
        hasSuccess: socketResponse?.success,
        hasData: socketResponse?.data,
        messageCount: Array.isArray(socketResponse?.data) ? socketResponse.data.length : 0
      });

      store.dispatch(setChatLoading(false));

      if (socketResponse?.success && socketResponse?.data && Array.isArray(socketResponse.data)) {
        const currentState = store.getState();
        const activeRide = (currentState as any).rides?.activeRide;
        
        Logger.log('💬 [CHAT_HISTORY] Active ride check:', {
          hasActiveRide: !!activeRide,
          activeRideId: activeRide?._id
        });
        
        if (!activeRide || !activeRide._id) {
          Logger.warn('💬 [CHAT_HISTORY] No active ride found for chat history');
          return;
        }

        // Transform messages for Redux
        const messages = socketResponse.data.map((msg, index) => ({
          messageId: `msg_history_${index}_${Date.now()}`,
          senderId: msg.senderId,
          senderType: msg.senderType,
          message: msg.message,
          timestamp: msg.timestamp,
          rideId: activeRide._id,
          isRead: true // Historical messages are considered read
        }));

        Logger.log('💬 [CHAT_HISTORY] Transformed messages:', messages);

        // Set chat history in Redux
        Logger.log('💬 [CHAT_HISTORY] About to dispatch setChatHistory');
        
        store.dispatch(setChatHistory({
          rideId: activeRide._id,
          messages
        }));
        
        // Verify Redux state after dispatch
        const updatedState = store.getState();
        const chatStateAfter = (updatedState as any).chat;
        Logger.log('💬 [CHAT_HISTORY] Redux state after dispatch:', {
          rideId: activeRide._id,
          messagesInRedux: chatStateAfter?.messages?.[activeRide._id]?.length || 0,
          reduxMessages: chatStateAfter?.messages?.[activeRide._id] || [],
          isLoading: chatStateAfter?.isLoading
        });
        
        Logger.log('✅ [CHAT_HISTORY] Chat history successfully loaded and stored in Redux');
      } else {
        Logger.error('💬 [CHAT_HISTORY] Invalid socket response for chat history:', {
          socketResponse,
          hasSuccess: socketResponse?.success,
          hasData: socketResponse?.data,
          isDataArray: Array.isArray(socketResponse?.data)
        });
        store.dispatch(setChatError('Failed to load chat history'));
      }

    } catch (error) {
      Logger.error('❌ [CHAT_HISTORY] Error handling chat history:', error);
      store.dispatch(setChatError('Error loading chat history'));
      store.dispatch(setChatLoading(false));
    }
  }

  /**
   * Send a chat message via socket
   */
  public static async sendChatMessage(rideId: string, message: string): Promise<void> {
    try {
      const socket = SocketService.getInstance();
      
      Logger.log('💬 [SEND_MESSAGE] Socket connection check:', {
        isConnected: socket.isConnected(),
        socketStatus: socket.getStatus(),
        socketInstance: !!socket,
        rideId,
        messageLength: message.length
      });
      
      if (!socket.isConnected()) {
        Logger.error('💬 [SEND_MESSAGE] Socket not connected, cannot send message');
        store.dispatch(setChatError('Cannot send message - connection lost'));
        
        // Add the message to Redux anyway for offline experience
        const userMessage = {
          messageId: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          senderId: 'user',
          senderType: 'user' as const,
          message,
          timestamp: new Date().toISOString(),
          rideId,
          isRead: true
        };
        store.dispatch(addMessage(userMessage));
        
        throw new Error('Socket not connected');
      }

      store.dispatch(setChatSending(true));

      const payload: SendChatMessagePayload = {
        rideId,
        message
      };

      Logger.log('💬 [SEND_MESSAGE] Sending chat message via socket:', {
        rideId,
        messageLength: message.length,
        payload
      });

      // Send message via socket
      socket.emit(SOCKET_EVENTS.SEND_CHAT_MESSAGE, JSON.stringify(payload));

      // Optimistically add the message to Redux
      const userMessage = {
        messageId: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        senderId: 'user', // User's ID
        senderType: 'user' as const,
        message,
        timestamp: new Date().toISOString(),
        rideId,
        isRead: true
      };

      store.dispatch(addMessage(userMessage));
      store.dispatch(setChatSending(false));

      Logger.log('✅ [SEND_MESSAGE] Chat message sent successfully');

    } catch (error) {
      Logger.error('❌ [SEND_MESSAGE] Error sending chat message:', error);
      store.dispatch(setChatError('Failed to send message'));
      store.dispatch(setChatSending(false));
      throw error;
    }
  }

  /**
   * Request chat history for a ride
   */
  public static async requestChatHistory(rideId: string): Promise<void> {
    try {
      const socket = SocketService.getInstance();
      
      Logger.log('💬 [REQUEST_CHAT_HISTORY] Starting request for ride:', rideId);
      Logger.log('💬 [REQUEST_CHAT_HISTORY] Socket connected:', socket.isConnected());
      
      if (!socket.isConnected()) {
        throw new Error('Socket not connected');
      }

      store.dispatch(setChatLoading(true));
      store.dispatch(setChatError(null));

      Logger.log('💬 [REQUEST_CHAT_HISTORY] Set loading=true, dispatching socket emit');

      // Request chat history via socket
      const payload = JSON.stringify({ rideId });
      Logger.log('💬 [REQUEST_CHAT_HISTORY] Emitting getChatHistory with payload:', payload);
      
      socket.emit(SOCKET_EVENTS.GET_CHAT_HISTORY, payload);
      
      Logger.log('💬 [REQUEST_CHAT_HISTORY] Socket emit completed');

    } catch (error) {
      Logger.error('❌ [REQUEST_CHAT_HISTORY] Error requesting chat history:', error);
      store.dispatch(setChatError('Failed to load chat history'));
      store.dispatch(setChatLoading(false));
      throw error;
    }
  }

  /**
   * Cleanup and destroy instance
   */
  public static destroy(): void {
    if (ChatEventHandler.instance) {
      // Clear the cleanup interval
      if (ChatEventHandler.instance.cleanupInterval) {
        clearInterval(ChatEventHandler.instance.cleanupInterval);
        ChatEventHandler.instance.cleanupInterval = null;
      }
      // Clear message cache
      ChatEventHandler.instance.recentMessages.clear();
      ChatEventHandler.instance = null;
    }
  }
} 