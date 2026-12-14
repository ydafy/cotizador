import { describe, expect, test } from 'bun:test';

import { selectStoreUrl } from './select-store-url';

const extra = {
  storeUrls: {
    android: 'https://play.google.com/store/apps/details?id=mx.example',
    ios: 'https://apps.apple.com/mx/app/id123',
  },
};

describe('selectStoreUrl', () => {
  test('returns the store link of the platform', () => {
    expect(selectStoreUrl(extra, 'android')).toBe(extra.storeUrls.android);
    expect(selectStoreUrl(extra, 'ios')).toBe(extra.storeUrls.ios);
  });

  test('returns null when the config has no link for the platform', () => {
    expect(selectStoreUrl(undefined, 'android')).toBeNull();
    expect(selectStoreUrl({}, 'ios')).toBeNull();
    expect(
      selectStoreUrl(
        { storeUrls: { android: extra.storeUrls.android } },
        'ios',
      ),
    ).toBeNull();
    expect(selectStoreUrl(extra, 'web')).toBeNull();
  });

  test('returns null when the configured link is not an https URL', () => {
    expect(
      selectStoreUrl({ storeUrls: { android: 'market://x' } }, 'android'),
    ).toBeNull();
    expect(selectStoreUrl({ storeUrls: { ios: 42 } }, 'ios')).toBeNull();
  });
});
