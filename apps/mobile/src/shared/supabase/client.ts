// Gives crypto.getRandomValues to React Native, for the session keys.
// oxlint-disable-next-line import/no-unassigned-import -- side-effect module
import 'react-native-get-random-values';

import type { Database } from '@cotizador/db-types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';

import type { Env } from '../env';

import { createEncryptedStorage } from './encrypted-storage';
import type { AppSupabaseClient } from './types';

/**
 * The one Supabase client, from the validated env (Supabase's Expo guide). The
 * session is encrypted in AsyncStorage under a key kept in SecureStore. The app
 * never reads a session from a URL: sign-in is by phone code only.
 */
export function createSupabaseClient(env: Env): AppSupabaseClient {
  const storage = createEncryptedStorage({
    keys: {
      getItem: (key) => SecureStore.getItemAsync(key),
      setItem: (key, value) => SecureStore.setItemAsync(key, value),
      removeItem: (key) => SecureStore.deleteItemAsync(key),
    },
    values: AsyncStorage,
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
  });
  return createClient<Database>(env.supabaseUrl, env.supabasePublishableKey, {
    auth: {
      storage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
}
