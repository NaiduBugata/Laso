import React, { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { SocketService } from '../src/services/socket/SocketService';
import { Logger } from '../utilities/utilityFunctions';

interface SocketEvent {
  id: string;
  eventName: string;
  data: any;
  timestamp: string;
}

export const SocketEventMonitor: React.FC = () => {
  const [events, setEvents] = useState<SocketEvent[]>([]);
  const [isVisible, setIsVisible] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('Unknown');
  const scrollViewRef = useRef<ScrollView>(null);

  useEffect(() => {
    const socketService = SocketService.getInstance();
    const socket = socketService.getSocket();

    if (socket) {
      // Monitor connection status
      const updateStatus = () => {
        setConnectionStatus(socket.connected ? 'Connected' : 'Disconnected');
      };

      socket.on('connect', updateStatus);
      socket.on('disconnect', updateStatus);
      updateStatus();

      // Monitor ALL socket events
      const handleEvent = (eventName: string, ...args: any[]) => {
        const newEvent: SocketEvent = {
          id: Date.now().toString() + Math.random(),
          eventName,
          data: args,
          timestamp: new Date().toISOString()
        };

        setEvents(prev => {
          const updated = [newEvent, ...prev.slice(0, 49)]; // Keep last 50 events
          return updated;
        });

        // Auto-scroll to top when new event arrives
        setTimeout(() => {
          scrollViewRef.current?.scrollTo({ y: 0, animated: true });
        }, 100);

        // Special logging for ride events
        if (eventName === 'rideStatus') {
          Logger.log('🔥 [MONITOR] Ride Status Event Detected!', {
            eventName,
            data: args,
            isAcceptance: args[0]?.data?.status === 14 || args[0]?.message?.includes('accepted')
          });
        }
      };

      socket.onAny(handleEvent);

      return () => {
        socket.off('connect', updateStatus);
        socket.off('disconnect', updateStatus);
        socket.offAny(handleEvent);
      };
    }
  }, []);

  const clearEvents = () => {
    setEvents([]);
  };

  const testManualEmit = () => {
    const socketService = SocketService.getInstance();
    const socket = socketService.getSocket();
    
    Logger.log('🧪 [TEST] Testing socket availability:', {
      socketService: !!socketService,
      socket: !!socket,
      socketConnected: socket?.connected,
      socketId: socket?.id,
      socketStatus: socketService.getStatus()
    });
    
    if (socket && socket.connected) {
      // Test if we can emit and receive our own event
      socket.emit('test_user_event', { 
        message: 'Manual test from user app',
        timestamp: new Date().toISOString(),
        userId: 'test_user'
      });
      
      Logger.log('🧪 [TEST] Manual test event emitted');
      
      // Also test a manual ride status simulation
      socket.emit('simulate_ride_acceptance', {
        rideId: 'test_ride_123',
        message: 'Testing ride acceptance flow'
      });
      
      Logger.log('🧪 [TEST] Simulated ride acceptance event emitted');
      
      // Test ping to see if socket can communicate
      socket.emit('ping', { timestamp: Date.now() });
      Logger.log('🧪 [TEST] Ping emitted to server');
      
      // Add a test event specifically for ride status
      socket.emit('test_ride_status', {
        success: true,
        message: "Test ride accepted",
        data: {
          driver_info: { name: "Test Driver" },
          status: 14,
          rideId: "test_ride_123"
        }
      });
      
      Logger.log('🧪 [TEST] Test ride status event emitted');
    } else if (socket && !socket.connected) {
      Logger.error('❌ [TEST] Socket exists but not connected:', socket.connected);
    } else {
      Logger.error('❌ [TEST] No socket available for testing - Socket not initialized');
      Logger.log('💡 [TEST] Make sure you are logged in and socket is connecting...');
    }
  };

  const getEventColor = (eventName: string) => {
    switch (eventName) {
      case 'rideStatus': return '#FF6B6B';
      case 'RideOtp': return '#4ECDC4';
      case 'completeRide': return '#45B7D1';
      case 'getLiveRide': return '#96CEB4';
      case 'connect': return '#51CF66';
      case 'disconnect': return '#FF8787';
      default: return '#868E96';
    }
  };

  if (!isVisible) {
    return (
      <TouchableOpacity 
        style={styles.toggleButton} 
        onPress={() => setIsVisible(true)}
      >
        <Text style={styles.toggleButtonText}>📡 Socket Monitor</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Socket Event Monitor</Text>
        <View style={styles.headerControls}>
          <View style={[styles.statusIndicator, { 
            backgroundColor: connectionStatus === 'Connected' ? '#51CF66' : '#FF8787' 
          }]}>
            <Text style={styles.statusText}>{connectionStatus}</Text>
          </View>
          <TouchableOpacity onPress={clearEvents} style={styles.clearButton}>
            <Text style={styles.clearButtonText}>Clear</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => testManualEmit()} style={styles.testButton}>
            <Text style={styles.testButtonText}>Test</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setIsVisible(false)} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView 
        ref={scrollViewRef}
        style={styles.eventsContainer}
        showsVerticalScrollIndicator={true}
      >
        {events.length === 0 ? (
          <View style={styles.noEventsContainer}>
            <Text style={styles.noEventsText}>No events yet... Waiting for socket events...</Text>
            <Text style={styles.noEventsHint}>
              Status: {connectionStatus}
            </Text>
            <Text style={styles.noEventsHint}>
              {connectionStatus === 'Connected' 
                ? '✅ Ready to receive events' 
                : '❌ Socket not connected - check authentication'}
            </Text>
          </View>
        ) : (
          events.map((event) => (
            <View key={event.id} style={styles.eventItem}>
              <View style={styles.eventHeader}>
                <Text style={[styles.eventName, { color: getEventColor(event.eventName) }]}>
                  {event.eventName}
                </Text>
                <Text style={styles.timestamp}>
                  {new Date(event.timestamp).toLocaleTimeString()}
                </Text>
              </View>
              <Text style={styles.eventData}>
                {JSON.stringify(event.data, null, 2)}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  toggleButton: {
    position: 'absolute',
    top: 50,
    right: 10,
    backgroundColor: '#175CD3',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    zIndex: 1000,
  },
  toggleButtonText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  container: {
    position: 'absolute',
    top: 90,
    left: 10,
    right: 10,
    height: 400,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    borderRadius: 10,
    zIndex: 1000,
    borderWidth: 1,
    borderColor: '#333',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  title: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  headerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusIndicator: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  clearButton: {
    backgroundColor: '#FF6B6B',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  clearButtonText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  testButton: {
    backgroundColor: '#4ECDC4',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  testButtonText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  closeButton: {
    backgroundColor: '#666',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  closeButtonText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  eventsContainer: {
    flex: 1,
    padding: 10,
  },
  noEventsContainer: {
    alignItems: 'center',
    marginTop: 20,
  },
  noEventsText: {
    color: '#666',
    textAlign: 'center',
    fontStyle: 'italic',
    marginBottom: 10,
  },
  noEventsHint: {
    color: '#888',
    textAlign: 'center',
    fontSize: 12,
    marginBottom: 5,
  },
  eventItem: {
    backgroundColor: '#1a1a1a',
    marginBottom: 8,
    padding: 10,
    borderRadius: 6,
    borderLeftWidth: 3,
    borderLeftColor: '#175CD3',
  },
  eventHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  eventName: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  timestamp: {
    color: '#666',
    fontSize: 12,
  },
  eventData: {
    color: '#ccc',
    fontSize: 11,
    fontFamily: 'monospace',
  },
}); 