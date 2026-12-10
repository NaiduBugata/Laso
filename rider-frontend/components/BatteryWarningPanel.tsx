import { SF, SW } from '@/utilities/fontScaling';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useBatteryLevel } from 'expo-battery';
import React from 'react';
import { SafeAreaView, StatusBar, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useAppTheme } from '@/hooks/useAppTheme';

const BatteryWarningPanel = () => {
  const { colors, mode } = useAppTheme();
  const batteryLevel = useBatteryLevel();
  const showWarning = batteryLevel < 0.20;
  if (!showWarning) return null;

  return (
    <SafeAreaView style={{ backgroundColor: colors.tokens.semantic.warning.background }}>
      <StatusBar barStyle={mode === 'dark' ? 'light-content' : 'dark-content'} />
      <View style={[styles.container, { backgroundColor: colors.tokens.semantic.warning.background }]}>
        <MaterialCommunityIcons
          name="battery-alert"
          size={50}
          color={colors.tokens.semantic.warning.foreground}
          style={styles.icon}
        />
        <View style={{flex:1}}>
        <Text style={[styles.title, { color: colors.tokens.semantic.warning.foreground }]}>
          Low Battery Warning - {Math.round(batteryLevel * 100)}%
        </Text>
        <Text style={[styles.message, { color: colors.tokens.semantic.warning.foreground }]}>
          Your battery is critically low at {Math.round(batteryLevel * 100)}%.
          Please connect your phone to a charger immediately to avoid interruptions.
        </Text>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    width:'100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop:SW(40),
    padding: 8,
    zIndex: 9999,
    paddingBottom:10
  },
  icon: {
    marginRight: 10,
  },
  title: {
    fontSize: SF(12),
    fontWeight: 'bold',
    marginBottom: 4,
  },
  message: {
    fontSize: SF(10),
  },
});

export default BatteryWarningPanel;
