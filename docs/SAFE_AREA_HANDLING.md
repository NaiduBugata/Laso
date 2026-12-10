# Safe Area Handling Guide

## Overview
This guide explains how to properly handle safe areas in the KTS User App to ensure UI elements don't go behind system navigation bars on Android devices.

## The Problem
On modern Android devices with gesture navigation or virtual navigation buttons, UI elements (especially buttons at the bottom of screens) can be hidden behind the system navigation bar if not properly handled.

## Solutions Implemented

### 1. SafeAreaWrapper Component Enhancement
The `SafeAreaWrapper` component has been updated to automatically add proper bottom padding:
- For scrollable content: `paddingBottom: Math.max(20, insets.bottom + 10)`
- For non-scrollable content: Same calculation applied

### 2. Custom Hook: useBottomSafeArea
Use this hook to get consistent bottom padding values:

```typescript
import { useBottomSafeArea } from '@/hooks/useBottomSafeArea';

const MyComponent = () => {
  const bottomPadding = useBottomSafeArea({ 
    additionalPadding: 15, // default: 10
    minPadding: 30 // default: 20
  });
  
  return (
    <View style={{ paddingBottom: bottomPadding }}>
      {/* Your content */}
    </View>
  );
};
```

### 3. BottomSafeAreaView Component
A wrapper component that automatically handles bottom padding:

```typescript
import BottomSafeAreaView from '@/components/BottomSafeAreaView';

const MyComponent = () => {
  return (
    <BottomSafeAreaView additionalPadding={15}>
      <Button title="Submit" onPress={handleSubmit} />
    </BottomSafeAreaView>
  );
};
```

## Best Practices

### For Bottom Sheets
Always include safe area calculations in bottom sheet components:

```typescript
const insets = useSafeAreaInsets();
const snapPoints = React.useMemo(() => {
  const baseHeight = 70;
  const safeAreaAdjustment = insets.bottom > 0 ? 5 : 0;
  return [`${baseHeight + safeAreaAdjustment}%`];
}, [insets.bottom]);
```

### For Fixed Bottom Buttons
Apply dynamic padding to button containers:

```typescript
<View style={[
  styles.buttonContainer,
  { paddingBottom: Math.max(30, insets.bottom + 20) }
]}>
  <TouchableOpacity style={styles.button}>
    <Text>Submit</Text>
  </TouchableOpacity>
</View>
```

### For ScrollViews and FlatLists
Add bottom padding to contentContainerStyle:

```typescript
<ScrollView
  contentContainerStyle={{
    paddingBottom: Math.max(20, insets.bottom + 10)
  }}
>
  {/* Content */}
</ScrollView>
```

## Common Patterns

### Pattern 1: Screen with Bottom Button
```typescript
const MyScreen = () => {
  const insets = useSafeAreaInsets();
  
  return (
    <SafeAreaWrapper>
      <View style={styles.content}>
        {/* Main content */}
      </View>
      <View style={[
        styles.bottomButton,
        { paddingBottom: Math.max(20, insets.bottom + 10) }
      ]}>
        <Button title="Continue" />
      </View>
    </SafeAreaWrapper>
  );
};
```

### Pattern 2: Modal with Bottom Actions
```typescript
const MyModal = () => {
  const bottomPadding = useBottomSafeArea();
  
  return (
    <Modal>
      <View style={styles.modalContent}>
        {/* Modal content */}
      </View>
      <View style={[styles.actions, { paddingBottom: bottomPadding }]}>
        <Button title="Cancel" />
        <Button title="Confirm" />
      </View>
    </Modal>
  );
};
```

## Testing
To test safe area handling:
1. Enable gesture navigation on Android device
2. Check all screens with bottom buttons/actions
3. Ensure no UI elements are hidden behind navigation bar
4. Test on devices with different navigation bar heights

## Affected Screens
The following screens have been updated with proper safe area handling:
- RequestRideScreen (RideConfirmationBottomSheet)
- RideSearchWaitingScreen
- RideScreen
- RideCompletedScreen
- Ride History
- MyAccountScreen
- EditProfileScreen
- ServicesScreen

## Migration Guide
When creating new screens or components with bottom elements:

1. Import `useSafeAreaInsets` or `useBottomSafeArea`
2. Apply dynamic padding to bottom elements
3. Test on devices with gesture navigation
4. Use `SafeAreaWrapper` for full screens
5. Use `BottomSafeAreaView` for individual components 