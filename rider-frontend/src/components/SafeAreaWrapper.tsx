import React from 'react';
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
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/Colors';
import { useAppTheme } from '@/hooks/useAppTheme';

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
  backgroundColor: requestedBackgroundColor,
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
  const { mode: colorScheme, colors } = useAppTheme();
  const backgroundColor = !requestedBackgroundColor
    ? colors.tokens.background.canvas
    : requestedBackgroundColor === Colors.light.background ||
        requestedBackgroundColor === Colors.light.tokens.background.canvas
      ? colors.tokens.background.canvas
      : requestedBackgroundColor === Colors.light.white
        ? colors.tokens.background.surface
        : requestedBackgroundColor === Colors.light.surfaceSecondary
          ? colors.tokens.background.subtle
          : requestedBackgroundColor;
  
  const content = (
    <View style={[styles.container, { backgroundColor }, style]}>
      <StatusBar
        barStyle={colorScheme === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={backgroundColor}
        translucent={false}
      />
      {scrollEnabled && !hasListView ? (
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            contentContainerStyle,
            {
              paddingBottom: insets.bottom || 20,
            }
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
        <View style={[styles.content, contentContainerStyle, { paddingBottom: insets.bottom }]}>
          {children}
        </View>
      )}
    </View>
  );

  const wrappedContent = dismissKeyboardOnPress ? (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      {content}
    </TouchableWithoutFeedback>
  ) : content;

  return (
    <SafeAreaView 
      style={[styles.safeArea, { backgroundColor }]} 
      edges={edges}
    >
      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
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
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
});

export default SafeAreaWrapper; 