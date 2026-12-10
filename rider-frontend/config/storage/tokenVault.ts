import { MMKV } from 'react-native-mmkv';

const VAULT_ACCESS_KEY = 'laso.vault.access_token';
const VAULT_REFRESH_KEY = 'laso.vault.refresh_token';
const VAULT_KEY_SEED = 'laso-device-vault-v1-key-2026';

export const encryptedAuthVault = new MMKV({
  id: 'laso-auth-vault',
  encryptionKey: VAULT_KEY_SEED,
});

export const tokenVaultStorage = {
  setTokens(accessToken: string | null, refreshToken?: string | null) {
    if (accessToken) {
      encryptedAuthVault.set(VAULT_ACCESS_KEY, accessToken);
    } else {
      encryptedAuthVault.delete(VAULT_ACCESS_KEY);
    }
    if (refreshToken !== undefined) {
      if (refreshToken) {
        encryptedAuthVault.set(VAULT_REFRESH_KEY, refreshToken);
      } else {
        encryptedAuthVault.delete(VAULT_REFRESH_KEY);
      }
    }
  },
  getAccessToken(): string | null {
    return encryptedAuthVault.getString(VAULT_ACCESS_KEY) || null;
  },
  getRefreshToken(): string | null {
    return encryptedAuthVault.getString(VAULT_REFRESH_KEY) || null;
  },
  clearTokens() {
    encryptedAuthVault.delete(VAULT_ACCESS_KEY);
    encryptedAuthVault.delete(VAULT_REFRESH_KEY);
  },
};
