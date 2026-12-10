// hooks/useBatteryLevel.ts
import { useState, useEffect } from 'react';
import * as Battery from 'expo-battery';

export const useBatteryLevel = () => {
  const [batteryLevel, setBatteryLevel] = useState<number>(1);

  useEffect(() => {
    const getBatteryLevel = async () => {
      const level = await Battery.getBatteryLevelAsync();
      setBatteryLevel(level);
    };

    const subscription = Battery.addBatteryLevelListener(({ batteryLevel }) => {
      setBatteryLevel(batteryLevel);
    });

    getBatteryLevel();

    return () => {
      subscription.remove();
    };
  }, []);

  return batteryLevel;
};