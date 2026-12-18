import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ExpoConfig } from 'expo/config';

import { buildConfig } from '../app.config';

function isAppJson(value: unknown): value is { expo: ExpoConfig } {
  if (typeof value !== 'object' || value === null || !('expo' in value)) {
    return false;
  }
  const { expo } = value;
  return typeof expo === 'object' && expo !== null && 'name' in expo;
}

function readAppJson(): ExpoConfig {
  const parsed: unknown = JSON.parse(
    readFileSync(join(import.meta.dir, '..', 'app.json'), 'utf8'),
  );
  if (!isAppJson(parsed)) {
    throw new Error('app.json has no expo config');
  }
  return parsed.expo;
}

// The e2e variant is a release build that Maestro drives against the local
// stack (odd/tasks/mobile-e2e-maestro.md, S2, S9).
describe('app.config.ts', () => {
  it('returns app.json unchanged for every build but the e2e variant', () => {
    for (const variant of [undefined, '', 'production', 'E2E']) {
      expect(buildConfig(readAppJson(), variant)).toEqual(readAppJson());
    }
  });

  it('gives the e2e variant its own package and name, and allows plain HTTP only there', () => {
    const base = readAppJson();
    const { name, android, plugins, ...rest } = buildConfig(
      readAppJson(),
      'e2e',
    );
    expect(name).toBe('Cotizador E2E');
    expect(android).toEqual({
      ...base.android,
      package: 'mx.cotizador.app.e2e',
    });
    expect(plugins).toEqual([
      ...(base.plugins ?? []),
      ['expo-build-properties', { android: { usesCleartextTraffic: true } }],
    ]);
    const {
      name: _name,
      android: _android,
      plugins: _plugins,
      ...baseRest
    } = base;
    expect(rest).toEqual(baseRest);
  });
});
