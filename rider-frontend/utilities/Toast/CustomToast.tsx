import React, {
  forwardRef,
  useImperativeHandle,
  useState,
  useRef,
} from "react";
import { StyleSheet, Animated, PanResponder } from "react-native";
import LottieView from "lottie-react-native";
import { ANIMATION } from "../../assets/animations";
import { Colors } from "../../constants/Colors";
import { ToastPropsTypes, ToastRefTypes } from "./ToastTypes";
import { ThemedText } from "../../components/ThemedText";
import { ThemedView } from "../../components/ThemedView";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth, normalizeHeight } from "../../utils/scalingUtils";

const Toast = forwardRef<ToastRefTypes, ToastPropsTypes>((_, ref) => {
  const [visible, setVisible] = useState(false);
  const [type, setType] = useState<"success" | "error" | "warn" | "info">(
    "success"
  );
  const [text, setText] = useState<string>("");
  const timerRef = useRef<NodeJS.Timeout | null>(null); // Reference to the timer

  const animatedValue = useRef(new Animated.Value(-100)).current; // Start off-screen

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (evt, gestureState) => {
        return gestureState.dy < -30; // Only allow swipe up gesture
      },
      onPanResponderGrant: () => {
        animatedValue.stopAnimation(); // Stop any ongoing animations
      },
      onPanResponderMove: (evt, gestureState) => {
        // Allow swiping up to dismiss the toast
        animatedValue.setValue(gestureState.dy); // Update position based on gesture
      },
      onPanResponderRelease: (evt, gestureState) => {
        if (gestureState.dy < -50) {
          // If swiped up enough, dismiss the toast
          hideToast();
        } else {
          // Otherwise, reset position
          Animated.spring(animatedValue, {
            toValue: 0, // Reset to original position
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  useImperativeHandle(ref, () => ({
    show: (newType: "success" | "error" | "warn" | "info", newText: string) => {
      setType(newType);
      setText(newText);
      setVisible(true);

      // Slide in animation
      Animated.timing(animatedValue, {
        toValue: 0, // Move to original position
        duration: 300, // Duration of slide in
        useNativeDriver: true,
      }).start();
      if (timerRef.current) {
        clearTimeout(timerRef.current); // Clear previous timer
      }
      timerRef.current = setTimeout(() => {
        hideToast();
      }, 3000); // Auto-dismiss after 3 seconds
    },
    dismiss: () => {
      hideToast(); // Expose the dismiss method
    },
  }));

  const hideToast = () => {
    // Slide out animation
    Animated.timing(animatedValue, {
      toValue: -100, // Move off-screen
      duration: 300, // Duration of slide out
      useNativeDriver: true,
    }).start(() => {
      setVisible(false); // Set visible to false after animation completes
    });
  };

  if (!visible) return null; // Return null if not visible

  const iconSource = {
    success: ANIMATION.SUCCESS,
    error: ANIMATION.ERROR,
    warn: ANIMATION.WARN,
    info: ANIMATION.INFO,
  }[type];

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [{ translateY: animatedValue }],
        },
      ]}
      {...panResponder.panHandlers} // Attach pan responder for swipe gesture
    >
      <LottieView source={iconSource} autoPlay loop style={styles.icon} />
      <ThemedView style={styles.textContainer}>
        <ThemedText style={styles.text}>{text}</ThemedText>
      </ThemedView>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: normalizeHeight(60),
    backgroundColor: Colors.light.background,
    padding: ResponsiveSpacing.medium,
    borderRadius: normalizeWidth(8),
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
    alignSelf: "center", // Centering properly
    maxWidth: "90%", // Increased for better text display
    minWidth: normalizeWidth(250), // Set a minimum width with responsive scaling
  },
  icon: {
    width: normalizeWidth(30),
    height: normalizeHeight(30),
    marginRight: ResponsiveSpacing.medium,
  },
  textContainer: {
    flex: 1, // Allow text to take available space
  },
  text: {
    fontSize: ResponsiveFontSizes.small,
    flexShrink: 1, // Prevents text from overflowing
    color: Colors.light.primary, // Ensure visibility
    // ThemedText will handle fontFamily and fontWeight
  },
});

export default Toast;
