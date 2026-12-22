// Gives crypto.getRandomValues to React Native, for the session keys.
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import 'react-native-get-random-values';

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import type { Env } from '../env';

import { createAppClient } from './create-app-client';
import {
  createEncryptedStorage,
  type KeyValueStore,
} from './encrypted-storage';
import type { AppSupabaseClient } from './types';

/**
 * The session store: encrypted in AsyncStorage under a key kept in SecureStore.
 * Make it once, because it runs its writes one at a time: a client and its
 * replacement must share it.
 */
export function createSessionStorage(): KeyValueStore {
  return createEncryptedStorage({
    keys: {
      getItem: (key) => SecureStore.getItemAsync(key),
      setItem: (key, value) => SecureStore.setItemAsync(key, value),
      removeItem: (key) => SecureStore.deleteItemAsync(key),
    },
    values: AsyncStorage,
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
  });
}

/** A Supabase client from the validated env (Supabase's Expo guide). */
export function createSupabaseClient(
  env: Env,
  storage: KeyValueStore,
): AppSupabaseClient {
  return createAppClient({
    url: env.supabaseUrl,
    key: env.supabasePublishableKey,
    storage,
  });
}
