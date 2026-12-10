# Font and View Scaling Migration Guide

## Overview
This guide outlines the hybrid approach implementation for fixing font and view scaling issues in the KTS user app.

## ✅ Phase 1: Global Configuration (COMPLETED)
- ✅ Enhanced `ThemedText` and `ThemedView` components with scaling control
- ✅ Created scaling utilities (`utils/scalingUtils.ts`)
- ✅ Created font scaling config (`config/fontScalingConfig.ts`)
- ✅ Integrated global font scaling control in `App.tsx`

## 🔄 Phase 2: Gradual Migration (IN PROGRESS)

### Priority Order for Migration:
1. **Critical UI Components** (Headers, Navigation, Buttons)
2. **Form Components** (Input fields, Labels)
3. **Content Components** (Lists, Cards, Text blocks)
4. **Layout Components** (Containers, Wrappers)

### Migration Steps:

#### Step 1: Replace `<Text>` with `<ThemedText>`
```jsx
// Before
<Text style={styles.title}>Welcome</Text>

// After
<ThemedText type="title">Welcome</ThemedText>
// or
<ThemedText style={styles.title}>Welcome</ThemedText>
```

#### Step 2: Replace `<View>` with `<ThemedView>`
```jsx
// Before
<View style={styles.container}>

// After
<ThemedView style={styles.container}>
// or for responsive scaling
<ThemedView responsive style={styles.container}>
```

#### Step 3: Use Scaling Utilities for Custom Styles
```jsx
import { ResponsiveFontSizes, ResponsiveSpacing, normalize } from '@/utils/scalingUtils';

const styles = StyleSheet.create({
  title: {
    fontSize: ResponsiveFontSizes.large,
    marginBottom: ResponsiveSpacing.medium,
  },
  container: {
    padding: ResponsiveSpacing.large,
    borderRadius: normalize(8),
  }
});
```

## 🎯 Components to Migrate First

### High Priority:
- [ ] Header components
- [ ] Navigation components
- [ ] Button components
- [ ] Input/Form components
- [ ] Modal/Bottom sheet components

### Medium Priority:
- [ ] List item components
- [ ] Card components
- [ ] Tab components
- [ ] Search components

### Low Priority:
- [ ] Static text components
- [ ] Icon wrapper components
- [ ] Spacer components

## 🧪 Testing Strategy

### Test on Multiple Devices:
1. **Small screens** (iPhone SE, small Android)
2. **Medium screens** (iPhone 12, standard Android)
3. **Large screens** (iPhone Plus, large Android)
4. **Tablets** (iPad, Android tablets)

### Test with Different Font Sizes:
1. **System Settings**: Increase font size to maximum
2. **Accessibility**: Test with accessibility font sizes
3. **Edge Cases**: Very small and very large text settings

## 🔧 Utility Functions Available

### Font Scaling:
```jsx
import { normalizeFontSize, ResponsiveFontSizes } from '@/utils/scalingUtils';

// Use predefined sizes
fontSize: ResponsiveFontSizes.large

// Or normalize custom sizes
fontSize: normalizeFontSize(18)
```

### Dimension Scaling:
```jsx
import { normalize, normalizeWidth, normalizeHeight, ResponsiveSpacing } from '@/utils/scalingUtils';

// Use predefined spacing
padding: ResponsiveSpacing.medium

// Or normalize custom dimensions
width: normalizeWidth(200),
height: normalizeHeight(100),
borderRadius: normalize(8)
```

### Screen Information:
```jsx
import { ScreenDimensions } from '@/utils/scalingUtils';

if (ScreenDimensions.isTablet) {
  // Tablet-specific styling
}

if (ScreenDimensions.isSmallScreen) {
  // Small screen adjustments
}
```

## 📋 Migration Checklist

### Before Starting:
- [ ] Backup current codebase
- [ ] Test app with current scaling issues
- [ ] Document problematic screens/components

### During Migration:
- [ ] Test each component after migration
- [ ] Check on multiple device sizes
- [ ] Verify no regression in functionality
- [ ] Update component documentation

### After Migration:
- [ ] Full app testing on various devices
- [ ] Performance testing
- [ ] Update team documentation
- [ ] Create component usage guidelines

## 🚀 Quick Start Commands

### Find components to migrate:
```bash
# Find all Text usage
grep -r "<Text" src/ --include="*.tsx" --include="*.ts"

# Find all View usage  
grep -r "<View" src/ --include="*.tsx" --include="*.ts"

# Find hardcoded font sizes
grep -r "fontSize:" src/ --include="*.tsx" --include="*.ts"
```

### Test scaling on different devices:
```bash
# iOS Simulator
npx react-native run-ios --simulator="iPhone SE (3rd generation)"
npx react-native run-ios --simulator="iPhone 14 Pro Max"

# Android Emulator
npx react-native run-android
```

## 🎉 Benefits After Migration

1. **Consistent UI**: No more text overflow or layout breaks
2. **Responsive Design**: Automatic scaling across device sizes
3. **Accessibility**: Better support for users with vision needs
4. **Maintainability**: Centralized scaling logic
5. **Performance**: Optimized rendering with proper scaling

## 🆘 Troubleshooting

### Common Issues:
1. **Text still overflowing**: Check if component uses `allowFontScaling={true}`
2. **Layout breaks**: Verify responsive props are set correctly
3. **Inconsistent sizing**: Ensure using scaling utilities consistently

### Debug Tools:
```jsx
// Add to any component for debugging
import { ScreenDimensions } from '@/utils/scalingUtils';
console.log('Screen info:', ScreenDimensions);
```

## 📞 Support
For questions or issues during migration, refer to:
- `components/ThemedText.tsx` - Enhanced text component
- `components/ThemedView.tsx` - Enhanced view component  
- `utils/scalingUtils.ts` - Scaling utility functions
- `config/fontScalingConfig.ts` - Global font scaling configuration
