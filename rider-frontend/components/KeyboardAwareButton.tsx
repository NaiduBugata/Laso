import React, { useEffect, useState, useRef } from 'react';
import {
  Keyboard,
  Platform,
  StyleSheet,
  TouchableOpacity,
  Text,
  ViewStyle,
  TextStyle,
  KeyboardEvent,
  View,
  Animated,
  LayoutAnimation,
  UIManager,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/hooks/useAppTheme';
import { SF } from '@/utilities/fontScaling';

// Enable LayoutAnimation for Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface KeyboardAwareButtonProps {
  onPress: () => void;
  title: string;
  disabled?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  backgroundColor?: string;
  textColor?: string;
}

export const KeyboardAwareButton: React.FC<KeyboardAwareButtonProps> = ({
  onPress,
  title,
  disabled = false,
  style,
  textStyle,
  backgroundColor,
  textColor,
}) => {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const resolvedBackgroundColor = disabled
    ? colors.tokens.disabled.background
    : backgroundColor ?? colors.tokens.action.primary;
  const resolvedTextColor = disabled
    ? colors.tokens.disabled.foreground
    : textColor ?? colors.tokens.action.onPrimary;
  const animatedValue = useRef(new Animated.Value(0)).current;
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const { height: screenHeight } = Dimensions.get('window');
  
  // Configure layout animation
  const configureLayoutAnimation = () => {
    LayoutAnimation.configureNext({
      duration: 300,
      update: {
        type: LayoutAnimation.Types.easeInEaseOut,
      },
    });
  };
  
  useEffect(() => {
    const showListener = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e: KeyboardEvent) => {
        const keyboardHeightValue = e.endCoordinates.height;
        setKeyboardHeight(keyboardHeightValue);
        setIsKeyboardVisible(true);
        configureLayoutAnimation();
        
        Animated.timing(animatedValue, {
          toValue: keyboardHeightValue,
          duration: Platform.OS === 'ios' ? 250 : 100,
          useNativeDriver: false,
        }).start();
      }
    );
    
    const hideListener = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setIsKeyboardVisible(false);
        setKeyboardHeight(0);
        configureLayoutAnimation();
        
        Animated.timing(animatedValue, {
          toValue: 0,
          duration: Platform.OS === 'ios' ? 250 : 100,
          useNativeDriver: false,
        }).start();
      }
    );
    
    return () => {
      showListener.remove();
      hideListener.remove();
    };
  }, [animatedValue]);
  
  // Calculate the button height + padding (approximately 80px)
  const buttonHeight = 80;
  
  // Calculate bottom position based on keyboard status
  const bottomPosition = animatedValue.interpolate({
    inputRange: [0, screenHeight],
    outputRange: [0, screenHeight],
    extrapolate: 'clamp',
  });
  
  return (
    <Animated.View 
      style={[
        styles.container,
        { backgroundColor: colors.tokens.background.surface },
        {
          bottom: isKeyboardVisible ? keyboardHeight : 0,
          zIndex: isKeyboardVisible ? 1000 : 1,
        },
        isKeyboardVisible && [
          styles.keyboardVisible,
          { borderTopColor: colors.tokens.border.subtle },
        ]
      ]}
    >
      <View style={[styles.buttonWrapper, { paddingBottom: insets.bottom || 10 }]}>
        <TouchableOpacity
          style={[
            styles.button,
            { backgroundColor: resolvedBackgroundColor },
            style,
          ]}
          onPress={onPress}
          disabled={disabled}
          activeOpacity={0.8}
        >
          <Text style={[
            styles.buttonText,
            { color: resolvedTextColor },
            textStyle,
          ]}>
            {title}
          </Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 10,
    elevation: 10,
  },
  keyboardVisible: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 20,
    borderTopWidth: 1,
  },
  buttonWrapper: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
  },
  button: {
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: SF(16),
    fontWeight: '600',
  },
});

export default KeyboardAwareButton; 