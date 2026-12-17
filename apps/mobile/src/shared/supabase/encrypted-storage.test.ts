import { describe, expect, test } from 'bun:test';

import {
  createEncryptedStorage,
  type KeyValueStore,
} from './encrypted-storage';

const memoryStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
};

const randomBytes = (length: number) =>
  crypto.getRandomValues(new Uint8Array(length));

// A store whose writes take the given times, so writes finish out of order:
// without serializing them, the second key lands while the first value is
// still being written.
const delayed = (delays: number[]) => {
  const store = memoryStore();
  let call = 0;
  return {
    ...store,
    setItem: async (key: string, value: string) => {
      const delay = delays[call] ?? 0;
      call += 1;
      await Bun.sleep(delay);
      await store.setItem(key, value);
    },
  };
};

const SESSION = JSON.stringify({
  access_token: 'header.payload.signature',
  refresh_token: 'refresh-token-value',
  user: { phone: '525500000001' },
});
const KEY = 'sb-127-auth-token';

const setUp = () => {
  const keys = memoryStore();
  const values = memoryStore();
  const storage = createEncryptedStorage({ keys, values, randomBytes });
  return { keys, values, storage };
};

describe('createEncryptedStorage', () => {
  test('returns what was stored', async () => {
    const { storage } = setUp();
    await storage.setItem(KEY, SESSION);
    expect(await storage.getItem(KEY)).toBe(SESSION);
  });

  test('returns text outside the basic plane unchanged, such as an emoji', async () => {
    const { storage } = setUp();
    const value = JSON.stringify({
      user_metadata: { display_name: 'Ana 😀 Dueña €' },
    });
    await storage.setItem(KEY, value);
    expect(await storage.getItem(KEY)).toBe(value);
  });

  test('keeps a 256-bit key in the key store and only ciphertext in the value store', async () => {
    const { keys, values, storage } = setUp();
    await storage.setItem(KEY, SESSION);
    expect(keys.data.get(KEY)).toMatch(/^[0-9a-f]{64}$/);
    const stored = values.data.get(KEY) ?? '';
    // The key's check value, then the ciphertext.
    expect(stored).toMatch(/^[0-9a-f]{16}:[0-9a-f]+$/);
    expect(stored).not.toContain('refresh-token-value');
    expect(stored).not.toBe(SESSION);
  });

  test('uses a new key on every write', async () => {
    const { keys, storage } = setUp();
    await storage.setItem(KEY, SESSION);
    const first = keys.data.get(KEY);
    await storage.setItem(KEY, SESSION);
    expect(keys.data.get(KEY)).not.toBe(first);
    expect(await storage.getItem(KEY)).toBe(SESSION);
  });

  test('returns null when nothing is stored', async () => {
    const { storage } = setUp();
    expect(await storage.getItem(KEY)).toBeNull();
  });

  test('returns null when the ciphertext has no key', async () => {
    const { keys, storage } = setUp();
    await storage.setItem(KEY, SESSION);
    keys.data.delete(KEY);
    expect(await storage.getItem(KEY)).toBeNull();
  });

  test('returns null when the key is not the one that encrypted the value', async () => {
    const { keys, storage } = setUp();
    await storage.setItem(KEY, SESSION);
    const firstKey = keys.data.get(KEY) ?? '';
    await storage.setItem(KEY, SESSION);
    keys.data.set(KEY, firstKey);
    expect(await storage.getItem(KEY)).toBeNull();
  });

  test('overlapping writes end with the last value and its own key', async () => {
    const keys = delayed([0, 10]);
    const values = delayed([30, 0]);
    const storage = createEncryptedStorage({ keys, values, randomBytes });
    await Promise.all([
      storage.setItem(KEY, 'first'),
      storage.setItem(KEY, 'second'),
    ]);
    expect(await storage.getItem(KEY)).toBe('second');
  });

  test('removes both the ciphertext and its key', async () => {
    const { keys, values, storage } = setUp();
    await storage.setItem(KEY, SESSION);
    await storage.removeItem(KEY);
    expect(keys.data.has(KEY)).toBe(false);
    expect(values.data.has(KEY)).toBe(false);
    expect(await storage.getItem(KEY)).toBeNull();
  });
});

describe('createEncryptedStorage with unreadable storage', () => {
  test('returns null when the ciphertext is not hex', async () => {
    const keys = memoryStore();
    const values = memoryStore();
    const storage = createEncryptedStorage({ keys, values, randomBytes });
    await storage.setItem('session', SESSION);
    const [check] = (values.data.get('session') ?? '').split(':');
    values.data.set('session', `${check}:zz!!`);
    expect(await storage.getItem('session')).toBeNull();
  });

  test('returns null when the key store cannot be read', async () => {
    const keys = memoryStore();
    const values = memoryStore();
    await createEncryptedStorage({ keys, values, randomBytes }).setItem(
      'session',
      SESSION,
    );
    const storage = createEncryptedStorage({
      keys: {
        ...keys,
        getItem: async () => {
          throw new Error('KeyStore unavailable');
        },
      },
      values,
      randomBytes,
    });
    expect(await storage.getItem('session')).toBeNull();
  });
});
