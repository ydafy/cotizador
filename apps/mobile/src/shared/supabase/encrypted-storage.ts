/**
 * The session store of Supabase's Expo guide: SecureStore holds values of at
 * most 2048 bytes, so each write makes a new AES-256 key, keeps it in the key
 * store (SecureStore) and keeps only the AES-CTR ciphertext in the value store
 * (AsyncStorage). The stores and the random source are injected, so Bun tests
 * run it without native modules.
 *
 * Two additions to the guide. The ciphertext carries a check value of its key,
 * so a key that does not match (a write cut halfway, a restored backup) reads
 * as no session instead of garbage. Writes run one at a time, so two token
 * refreshes cannot leave one write's key next to the other's ciphertext.
 */
import aesjs from 'aes-js';

export interface KeyValueStore {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

const KEY_BYTES = 256 / 8;
const CHECK_BYTES = 8;

// aes-js 3.1.2 decodes UTF-8 without four-byte sequences, so an emoji would come
// back as other characters. decodeURIComponent reads all valid UTF-8 and throws
// URIError on invalid bytes, which getItem reads as no session.
const utf8FromBytes = (bytes: Uint8Array): string =>
  decodeURIComponent(
    Array.from(bytes, (byte) => `%${byte.toString(16).padStart(2, '0')}`).join(
      '',
    ),
  );

const cipherFor = (key: Uint8Array) =>
  new aesjs.ModeOfOperation.ctr(key, new aesjs.Counter(1));

// The key check value: the first bytes of a zero block encrypted with the key.
// It identifies the key without revealing it.
const checkValue = (key: Uint8Array) =>
  aesjs.utils.hex.fromBytes(
    new aesjs.ModeOfOperation.ecb(key)
      .encrypt(new Uint8Array(16))
      .slice(0, CHECK_BYTES),
  );

export function createEncryptedStorage({
  keys,
  values,
  randomBytes,
}: {
  keys: KeyValueStore;
  values: KeyValueStore;
  randomBytes: (length: number) => Uint8Array;
}): KeyValueStore {
  let queue: Promise<unknown> = Promise.resolve();
  // Runs each operation after the previous one settles, failed or not.
  const serial = <T>(operation: () => Promise<T>): Promise<T> => {
    const next = queue.then(operation, operation);
    queue = next.catch(() => undefined);
    return next;
  };

  return {
    // A session that cannot be read is no session: supabase-js never reports the
    // initial session when getItem throws, which would leave the app loading forever.
    getItem: (name) =>
      serial(async () => {
        try {
          const stored = await values.getItem(name);
          const keyHex = stored ? await keys.getItem(name) : null;
          if (!stored || !keyHex) {
            return null;
          }
          const [check, encrypted] = stored.split(':');
          const key = aesjs.utils.hex.toBytes(keyHex);
          if (
            !encrypted ||
            key.length !== KEY_BYTES ||
            check !== checkValue(key)
          ) {
            return null;
          }
          const bytes = cipherFor(key).decrypt(
            aesjs.utils.hex.toBytes(encrypted),
          );
          return utf8FromBytes(bytes);
        } catch {
          return null;
        }
      }),
    setItem: (name, value) =>
      serial(async () => {
        const key = randomBytes(KEY_BYTES);
        const encrypted = cipherFor(key).encrypt(
          aesjs.utils.utf8.toBytes(value),
        );
        await keys.setItem(name, aesjs.utils.hex.fromBytes(key));
        await values.setItem(
          name,
          `${checkValue(key)}:${aesjs.utils.hex.fromBytes(encrypted)}`,
        );
      }),
    removeItem: (name) =>
      serial(async () => {
        await values.removeItem(name);
        await keys.removeItem(name);
      }),
  };
}
