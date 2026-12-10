import { Logger } from '@/utilities/utilityFunctions';
import React, { useState, useEffect, useCallback } from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  TouchableOpacity, 
  Animated, 
  Dimensions, 
  ActivityIndicator,
  StatusBar
} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/Colors';
import { SF, SH, SW } from '@/utilities/fontScaling';
import { useAppTheme } from '@/hooks/useAppTheme';

const { width } = Dimensions.get('window');

interface InternetConnectionWrapperProps {
  children: React.ReactNode;
}

const InternetConnectionWrapper: React.FC<InternetConnectionWrapperProps> = ({ children }) => {
  const { colors, mode } = useAppTheme();
  const [isConnected, setIsConnected] = useState<boolean | null>(true);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);
  const slideAnim = useState(new Animated.Value(0))[0];

  const checkConnection = useCallback(async () => {
    try {
      setIsRetrying(true);
      const state = await NetInfo.fetch();
      setIsConnected(state.isConnected|| state.isInternetReachable);
      setIsRetrying(false);
    } catch (error) {
      Logger.error('Error checking internet connection:', error);
      setIsRetrying(false);
    }
  }, []);

  useEffect(() => {
    // Initial check
    checkConnection();

    // Subscribe to network state updates
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsConnected(state.isConnected);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (isConnected === false) {
      // Show the no internet screen
      Animated.timing(slideAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }).start();
    } else if (isConnected === true) {
      // Hide the no internet screen
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }).start();
    }
  }, [isConnected, slideAnim]);

  const handleRetry = () => {
    checkConnection();
  };

  return (
    <View style={{ flex: 1 }}>
      {children}
      <StatusBar
        translucent={false}
        backgroundColor={colors.tokens.background.canvas}
        barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
      />
      
      {isConnected === false && (
        <Animated.View
          style={[
            styles.noInternetContainer,
            {
              backgroundColor: colors.tokens.action.primary,
              transform: [
                {
                  translateY: slideAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [600, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={styles.contentContainer}>
            <View style={styles.iconContainer}>
              <Ionicons name="cloud-offline" size={80} color={colors.tokens.action.onPrimary} />
            </View>
            
            <Text style={[styles.title, { color: colors.tokens.action.onPrimary }]}>No Internet Connection</Text>
            
            <Text style={[styles.description, { color: colors.tokens.action.onPrimary }]}>
              Please check your internet connection and try again. Your app needs an 
              active internet connection to function properly.
            </Text>
            
            <TouchableOpacity
              style={[
                styles.retryButton,
                { borderColor: colors.tokens.action.onPrimary },
              ]}
              onPress={handleRetry}
              disabled={isRetrying}
            >
              {isRetrying ? (
                <View style={styles.retryButtonContent}>
                  <ActivityIndicator size="small" color={colors.tokens.action.onPrimary} />
                  <Text style={[styles.retryButtonText, { marginLeft: 8 }]}>Checking...</Text>
                </View>
              ) : (
                <View style={styles.retryButtonContent}>
                  <Ionicons name="refresh" size={18} color={colors.tokens.action.onPrimary} />
                  <Text style={[styles.retryButtonText, { marginLeft: 8 }]}>Retry Connection</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  noInternetContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.light.tokens.action.primary,
    opacity: 0.8,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  contentContainer: {
    width: width * 0.85,
    alignItems: 'center',
    padding: SW(20),
  },
  iconContainer: {
    width: SW(150),
    height: SW(150),
    borderRadius: SW(75),
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SH(20),
  },
  title: {
    fontSize: SF(24),
    fontWeight: 'bold',
    color: Colors.light.tokens.action.onPrimary,
    marginBottom: SH(15),
    textAlign: 'center',
  },
  description: {
    fontSize: SF(16),
    color: Colors.light.tokens.action.onPrimary,
    textAlign: 'center',
    marginBottom: SH(30),
    lineHeight: SF(22),
    opacity: 0.9,
  },
  retryButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingVertical: SH(15),
    paddingHorizontal: SW(25),
    borderRadius: SW(30),
    borderWidth: 1,
    borderColor: Colors.light.tokens.action.onPrimary,
  },
  retryButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: {
    fontSize: SF(16),
    fontWeight: '600',
    color: Colors.light.tokens.action.onPrimary,
  },
});

export default InternetConnectionWrapper;
