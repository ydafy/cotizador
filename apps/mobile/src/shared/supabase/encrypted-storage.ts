/**
 * The session store of Supabase's Expo guide: SecureStore holds values of at
 * most 2048 bytes, so each write makes a new AES-256 key, keeps it in the key
 * store (SecureStore) and keeps only the AES-CTR ciphertext in the value store
 * (AsyncStorage). The stores and the random source are injected, so Bun tests
 * run it without native modules.
 */
import aesjs from 'aes-js';

export interface KeyValueStore {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

const KEY_BYTES = 256 / 8;

const cipherFor = (key: Uint8Array) =>
  new aesjs.ModeOfOperation.ctr(key, new aesjs.Counter(1));

export function createEncryptedStorage({
  keys,
  values,
  randomBytes,
}: {
  keys: KeyValueStore;
  values: KeyValueStore;
  randomBytes: (length: number) => Uint8Array;
}): KeyValueStore {
  return {
    async getItem(name) {
      const encrypted = await values.getItem(name);
      if (!encrypted) {
        return null;
      }
      const keyHex = await keys.getItem(name);
      if (!keyHex) {
        return null;
      }
      const bytes = cipherFor(aesjs.utils.hex.toBytes(keyHex)).decrypt(
        aesjs.utils.hex.toBytes(encrypted),
      );
      return aesjs.utils.utf8.fromBytes(bytes);
    },
    async setItem(name, value) {
      const key = randomBytes(KEY_BYTES);
      const encrypted = cipherFor(key).encrypt(aesjs.utils.utf8.toBytes(value));
      await keys.setItem(name, aesjs.utils.hex.fromBytes(key));
      await values.setItem(name, aesjs.utils.hex.fromBytes(encrypted));
    },
    async removeItem(name) {
      await values.removeItem(name);
      await keys.removeItem(name);
    },
  };
}
