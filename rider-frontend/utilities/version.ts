// utils/version.ts
import Constants from 'expo-constants';

interface ExtraConfig {
  version: string;
  versionCode: number;
}

export const getAppVersion = (): string => {
  const extra = Constants.expoConfig?.extra as ExtraConfig | undefined;
  return extra?.version || Constants.expoConfig?.version || '1.0.0';
};

export const getVersionCode = (): number => {
  const extra = Constants.expoConfig?.extra as ExtraConfig | undefined;
  return extra?.versionCode || 1;
};

export const compareVersions = (serverVersion: string, clientVersion: string = getAppVersion()): number => {
  const serverParts = serverVersion.split('.').map(Number);
  const clientParts = clientVersion.split('.').map(Number);

  for (let i = 0; i < Math.max(serverParts.length, clientParts.length); i++) {
    const serverPart = serverParts[i] || 0;
    const clientPart = clientParts[i] || 0;

    if (serverPart > clientPart) return -1; // Server version is newer
    if (serverPart < clientPart) return 1;  // Client version is newer
  }

  return 0; // Versions are equal
};