# Android Font Setup Guide

## ✅ Completed Setup

### 1. Font Files Added to Android
- **Location**: `android/app/src/main/assets/fonts/`
- **Files Added**:
  - `Roboto-Regular.ttf`
  - `Roboto-Medium.ttf`
  - `Roboto-Bold.ttf`
  - `Roboto-Light.ttf`
  - `Roboto-Thin.ttf`
  - `Roboto-Black.ttf`
  - `Roboto-Italic.ttf`
  - `Roboto-BoldItalic.ttf`
  - `Roboto-LightItalic.ttf`
  - `Roboto-MediumItalic.ttf`
  - `Roboto-ThinItalic.ttf`
  - `Roboto-BlackItalic.ttf`

### 2. Configuration Files Created
- **`react-native.config.js`**: Links font assets for React Native CLI
- **`android/app/src/main/assets/fonts/fonts.xml`**: Android font family configuration
- **Enhanced `utils/fontUtils.ts`**: Platform-aware font handling

### 3. Platform-Specific Font Mapping

#### iOS Font Names:
- Regular: `"Roboto"`
- Medium: `"RobotoSemibold"`
- Bold: `"RobotoBold"`

#### Android Font Names:
- Regular: `"Roboto-Regular"`
- Medium: `"Roboto-Medium"`
- Bold: `"Roboto-Bold"`

## 🧪 Testing Instructions

### Step 1: Clean and Rebuild
```bash
# Clean React Native cache
npx react-native start --reset-cache

# Clean Android build
cd android
./gradlew clean
cd ..

# Rebuild for Android
npx react-native run-android
```

### Step 2: Test Font Consistency
1. **Open app on Android device/emulator**
2. **Navigate to screens with ThemedText components**:
   - GettingStartedScreen
   - Any screen with HeaderWithBack
3. **Change device font size**:
   - Go to Android Settings → Display → Font size
   - Set to "Largest" or use accessibility settings
4. **Verify**:
   - Text should remain Roboto font family
   - Text should not overflow or break layout
   - Font scaling should be controlled by app, not system

### Step 3: Debug Font Issues
If fonts don't appear correctly:

1. **Check font files exist**:
   ```bash
   ls android/app/src/main/assets/fonts/
   ```

2. **Verify font names in code**:
   ```javascript
   // In your component, temporarily log font info
   console.log('Platform:', Platform.OS);
   console.log('Font config:', getRobotoFont('regular'));
   ```

3. **Check Android logs**:
   ```bash
   npx react-native log-android
   ```

## 🔧 Troubleshooting

### Issue: Fonts not loading on Android
**Solution**: 
1. Ensure font files are in `android/app/src/main/assets/fonts/`
2. Clean and rebuild project
3. Check font file names match exactly (case-sensitive)

### Issue: Font names not working
**Solution**:
1. Use platform-specific font names:
   - Android: `"Roboto-Regular"`, `"Roboto-Bold"`, etc.
   - iOS: `"Roboto"`, `"RobotoBold"`, etc.
2. Our `fontUtils.ts` handles this automatically

### Issue: System fonts still overriding
**Solution**:
1. Ensure `setupGlobalFontScaling('disable')` is called in App.tsx
2. Use `ThemedText` with `enforceRoboto={true}` (default)
3. Check that font styles are applied in correct order

## 📱 Platform Differences

### iOS:
- Uses font family names from loaded fonts
- Font weights handled via `fontWeight` property
- Generally more consistent font rendering

### Android:
- Uses font file names as font family
- May require specific font files for different weights
- Font rendering can vary between Android versions

## ✅ Verification Checklist

- [ ] Font files copied to `android/app/src/main/assets/fonts/`
- [ ] `react-native.config.js` created
- [ ] Android project cleaned and rebuilt
- [ ] App tested on Android device/emulator
- [ ] Font scaling disabled globally
- [ ] ThemedText components enforce Roboto fonts
- [ ] Text remains consistent across different system font sizes
- [ ] No layout overflow issues on Android

## 🚀 Next Steps

1. **Test on multiple Android devices** with different OS versions
2. **Test with different system font sizes** and accessibility settings
3. **Monitor app performance** to ensure font loading doesn't impact startup time
4. **Consider adding font preloading** if needed for better performance

## 📞 Support Commands

```bash
# Link fonts (if using React Native CLI)
npx react-native link

# Check Android build
cd android && ./gradlew assembleDebug

# Reset Metro cache
npx react-native start --reset-cache

# Clean everything
npx react-native clean
```
