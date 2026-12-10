import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { useSelector } from 'react-redux';
import { SocketService } from '../src/services/socket/SocketService';
import { SocketIntegration } from '../src/services/socket/SocketIntegration';
import { Logger } from '../utilities/utilityFunctions';

/**
 * SocketConnectionDebugger - Comprehensive socket connection diagnosis
 */
export const SocketConnectionDebugger: React.FC = () => {
  const [debugInfo, setDebugInfo] = useState<any>({});
  const [isVisible, setIsVisible] = useState(false);

  // Get auth state from Redux
  const authState = useSelector((state: any) => state.auth);
  const socketState = useSelector((state: any) => state.socket);
  const rideState = useSelector((state: any) => state.rides);

  const fixAuthState = () => {
    Logger.log('🔧 [AUTH_FIX] Attempting to fix auth state...');
    
    try {
      if (authState?.token && authState?.userData) {
        // Import auth slice actions and store
        const { setUserData } = require('../redux/slice/authSlice');
        const { store } = require('../redux/store');
        
        // Re-dispatch setUserData to fix isAuthenticated flag
        store.dispatch(setUserData({ 
          user: authState.userData, 
          token: authState.token 
        }));
        
        Logger.log('✅ [AUTH_FIX] Auth state fixed - re-running diagnostics...');
        
        // Re-run diagnostics after fix
        setTimeout(runDiagnostics, 1000);
      } else {
        Logger.error('❌ [AUTH_FIX] Cannot fix auth state - missing token or userData');
      }
    } catch (error: any) {
      Logger.error('❌ [AUTH_FIX] Error fixing auth state:', error);
    }
  };

  const runDiagnostics = () => {
    Logger.log('🔍 [DEBUG] Running comprehensive socket diagnostics...');

    try {
      // 1. Check SocketService
      const socketService = SocketService.getInstance();
      const socket = socketService.getSocket();
      const socketStatus = socketService.getStatus();
      const socketMetrics = socketService.getMetrics();
      const isConnected = socketService.isConnected();

      // 2. Check SocketIntegration
      const socketIntegration = SocketIntegration.getInstance();

      // 3. Collect all debug information
      const info = {
        timestamp: new Date().toISOString(),
        
        // Auth State
        auth: {
          isAuthenticated: authState?.isAuthenticated || false,
          hasToken: !!authState?.token,
          tokenPreview: authState?.token ? authState.token.substring(0, 15) + '...' : 'No token',
          userData: !!authState?.userData
        },
        
        // Socket Service State
        socketService: {
          exists: !!socketService,
          status: socketStatus,
          isConnected: isConnected,
          socket: {
            exists: !!socket,
            connected: socket?.connected,
            id: socket?.id || 'No ID'
          },
          metrics: socketMetrics
        },
        
        // Socket Integration State
        socketIntegration: {
          exists: !!socketIntegration,
          isFCMFallbackActive: socketIntegration?.isFCMFallbackActive?.() || false
        },
        
        // Redux Socket State
        reduxSocket: {
          connection: socketState?.connection || {},
          status: socketState?.connection?.status || 'Unknown'
        },
        
        // Redux Ride State
        reduxRides: {
          activeRide: rideState?.activeRide || null,
          hasActiveRide: !!(rideState?.activeRide && rideState?.activeRide._id),
          shouldNavigateToRideScreen: rideState?.shouldNavigateToRideScreen || false,
          shouldNavigateToRequestRide: rideState?.shouldNavigateToRequestRide || false
        }
      };

      setDebugInfo(info);
      
      // Log critical issues
      Logger.log('🔍 [DEBUG] Socket Diagnostics Results:', info);

    } catch (error: any) {
      Logger.error('❌ [DEBUG] Error running diagnostics:', error);
      setDebugInfo({ error: error?.message || 'Unknown error' });
    }
  };

  useEffect(() => {
    if (isVisible) {
      runDiagnostics();
    }
  }, [isVisible]);

  if (!isVisible) {
    return (
      <TouchableOpacity 
        style={styles.toggleButton} 
        onPress={() => setIsVisible(true)}
      >
        <Text style={styles.toggleButtonText}>🔍 Debug Socket</Text>
      </TouchableOpacity>
    );
  }

      return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Socket Debug</Text>
          <View style={styles.headerControls}>
            <TouchableOpacity onPress={fixAuthState} style={styles.fixButton}>
              <Text style={styles.buttonText}>Fix Auth</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setIsVisible(false)} style={styles.closeButton}>
              <Text style={styles.buttonText}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>

      <ScrollView style={styles.content}>
        <Text style={styles.debugText}>
          {JSON.stringify(debugInfo, null, 2)}
        </Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  toggleButton: {
    position: 'absolute',
    top: 90,
    left: 10,
    backgroundColor: '#FF6B6B',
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
    top: 130,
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
    fontSize: 14,
    fontWeight: 'bold',
  },
  headerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fixButton: {
    backgroundColor: '#FF6B6B',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  closeButton: {
    backgroundColor: '#666',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  buttonText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
    padding: 10,
  },
  debugText: {
    color: '#ccc',
    fontSize: 10,
    fontFamily: 'monospace',
  },
}); 