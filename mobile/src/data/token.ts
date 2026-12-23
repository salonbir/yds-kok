import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { read, remove, write } from './storage';

const KEY = 'session-token';
// SecureStore does not exist on the web, which is only a development preview.
const isWeb = Platform.OS === 'web';

export async function getToken(): Promise<string | null> {
  return isWeb ? read<string | null>(KEY, null) : SecureStore.getItemAsync(KEY);
}

export async function setToken(token: string | null): Promise<void> {
  if (isWeb) return token ? write(KEY, token) : remove(KEY);
  return token ? SecureStore.setItemAsync(KEY, token) : SecureStore.deleteItemAsync(KEY);
}
