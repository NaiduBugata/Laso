import React, { useEffect } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
  Keyboard,
  TouchableWithoutFeedback,
  ViewStyle,
  ScrollViewProps,
  RefreshControl,
  RefreshControlProps,
  NativeModules,
} from 'react-native';
import { useSelector } from 'react-redux';

import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/Colors';
import { ThemedView } from '@/components/ThemedView';
import { ResponsiveSpacing } from '@/utils/scalingUtils';
import { RootState } from '@/redux/store';

interface SafeAreaWrapperProps extends Omit<ScrollViewProps, 'refreshControl'> {
  children: React.ReactNode;
  style?: ViewStyle;
  scrollEnabled?: boolean;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  showsVerticalScrollIndicator?: boolean;
  contentContainerStyle?: ViewStyle;
  backgroundColor?: string;
  edges?: Array<'top' | 'right' | 'bottom' | 'left'>;
  keyboardVerticalOffset?: number;
  dismissKeyboardOnPress?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  bounces?: boolean;
  stickyHeaderIndices?: number[];
  onScroll?: any;
  hasListView?: boolean;
}

export const SafeAreaWrapper: React.FC<SafeAreaWrapperProps> = ({
  children,
  style,
  scrollEnabled = true,
  keyboardShouldPersistTaps = 'handled',
  showsVerticalScrollIndicator = false,
  contentContainerStyle,
  backgroundColor,
  edges = ['top', 'bottom'],
  keyboardVerticalOffset = 0,
  dismissKeyboardOnPress = true,
  refreshControl,
  bounces = true,
  stickyHeaderIndices,
  onScroll,
  hasListView = false,
  ...scrollViewProps
}) => {
  const insets = useSafeAreaInsets();
  const colorScheme = useSelector((state: RootState) => state.theme.mode);
  const resolvedBackgroundColor = !backgroundColor
    ? Colors[colorScheme].background
    : colorScheme === 'dark' && backgroundColor === Colors.light.background
      ? Colors.dark.background
      : colorScheme === 'dark' && backgroundColor === Colors.light.white
        ? Colors.dark.tokens.background.surface
        : colorScheme === 'dark' &&
            backgroundColor === Colors.light.surfaceSecondary
          ? Colors.dark.surfaceSecondary
          : backgroundColor;

  // Set consistent background color to ensure navigation buttons are visible
  // Set StatusBar and navigation bar styles
  useEffect(() => {
    if (Platform.OS === 'android') {
      // The status bar background color
      // StatusBar.setBackgroundColor(Colors.light.gray);
      StatusBar.setTranslucent(false);
      
      // For navigation buttons color - this affects Android system navigation buttons
      if (StatusBar.setBarStyle) {
        // 'light-content' gives WHITE navigation buttons
        // 'dark-content' gives BLACK navigation buttons
        StatusBar.setBarStyle(colorScheme === 'dark' ? 'light-content' : 'dark-content');
      }
    }
  }, [colorScheme]);
  
  const content = (
    <>
      <StatusBar
        barStyle={colorScheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={resolvedBackgroundColor}
        translucent={false}
      />
      {scrollEnabled && !hasListView ? (
        <ScrollView
          style={[{ flex: 1, backgroundColor: resolvedBackgroundColor }, style]}
          contentContainerStyle={[
            styles.scrollContent,
            contentContainerStyle,
          ]}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          showsVerticalScrollIndicator={showsVerticalScrollIndicator}
          refreshControl={refreshControl}
          bounces={bounces}
          stickyHeaderIndices={stickyHeaderIndices}
          onScroll={onScroll}
          {...scrollViewProps}
        >
          {children}
        </ScrollView>
      ) : (
        <ThemedView style={[styles.content, contentContainerStyle, style]}>
          {children}
        </ThemedView>
      )}
    </>
  );

  const wrappedContent = dismissKeyboardOnPress ? (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <ThemedView style={{ flex: 1 }}>
        {content}
      </ThemedView>
    </TouchableWithoutFeedback>
  ) : content;

  return (
    <SafeAreaView 
      style={[styles.safeArea, { backgroundColor: resolvedBackgroundColor }]} 
      edges={edges}
    >
      <KeyboardAvoidingView
        style={[styles.keyboardAvoid, { backgroundColor: resolvedBackgroundColor }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={keyboardVerticalOffset}
      >
        {wrappedContent}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  keyboardAvoid: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: ResponsiveSpacing.small,
  },
});

export default SafeAreaWrapper; 