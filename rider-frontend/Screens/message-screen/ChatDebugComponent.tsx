import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import { Logger } from '@/utilities/utilityFunctions';
import { setChatHistory, addMessage } from '@/redux/slice/chatSlice';
import { SocketService } from '@/src/services/socket/SocketService';
import { SocketIntegration } from '@/src/services/socket/SocketIntegration';

interface ChatDebugComponentProps {
  rideId: string;
}

const ChatDebugComponent: React.FC<ChatDebugComponentProps> = ({ rideId }) => {
  const dispatch = useDispatch();
  const chatState = useSelector((state: any) => state.chat);
  const socketState = useSelector((state: any) => state.socket);
  const authToken = useSelector((state: any) => state.auth?.token);
  
  useEffect(() => {
    Logger.log('🐛 [CHAT_DEBUG] Current Redux chat state:', chatState);
    Logger.log('🐛 [CHAT_DEBUG] Messages for ride:', rideId, chatState?.messages?.[rideId]);
  }, [rideId, chatState]);
  
  const messageCount = chatState?.messages?.[rideId]?.length || 0;
  
  // Get socket connection info
  const socket = SocketService.getInstance();
  const isSocketConnected = socket.isConnected();
  const socketStatus = socket.getStatus();
  
  const handleForceConnect = async () => {
    try {
      Logger.log('🔧 [DEBUG] Force connecting socket...');
      const integration = SocketIntegration.getInstance();
      if (authToken) {
        await integration.initialize(authToken);
        await integration.connect();
        Logger.log('✅ [DEBUG] Force connection completed');
      } else {
        Logger.error('❌ [DEBUG] No auth token available');
      }
    } catch (error) {
      Logger.error('❌ [DEBUG] Force connection failed:', error);
    }
  };
  
  return (
    <View style={styles.container}>
      <Text style={styles.debugText}>🐛 Chat Debug Info:</Text>
      <Text style={styles.debugText}>Ride ID: {rideId}</Text>
      <Text style={styles.debugText}>Messages Count: {messageCount}</Text>
      <Text style={styles.debugText}>Loading: {chatState?.isLoading ? 'Yes' : 'No'}</Text>
      <Text style={styles.debugText}>Error: {chatState?.error || 'None'}</Text>
      <Text style={styles.debugText}>Has Chat State: {chatState ? 'Yes' : 'No'}</Text>
      
      <Text style={styles.debugText}>🔌 Socket Debug:</Text>
      <Text style={styles.debugText}>Socket Connected: {isSocketConnected ? 'Yes' : 'No'}</Text>
      <Text style={styles.debugText}>Socket Status: {socketStatus}</Text>
      <Text style={styles.debugText}>Has Auth Token: {authToken ? 'Yes' : 'No'}</Text>
      <Text style={styles.debugText}>Redux Socket State: {JSON.stringify(socketState)}</Text>
      
      <TouchableOpacity style={styles.button} onPress={handleForceConnect}>
        <Text style={styles.buttonText}>🔧 Force Connect Socket</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#f0f0f0',
    padding: 10,
    margin: 10,
    borderRadius: 5,
  },
  debugText: {
    fontSize: 12,
    color: '#333',
    marginBottom: 2,
  },
  button: {
    backgroundColor: '#175CD3',
    padding: 8,
    borderRadius: 5,
    marginTop: 10,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
});

export default ChatDebugComponent; 