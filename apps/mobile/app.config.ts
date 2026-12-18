/**
 * Expo reads app.json first and passes it here. Every build but the e2e
 * variant gets it unchanged. `APP_VARIANT=e2e` builds the release APK that
 * Maestro drives against the local Supabase stack
 * (odd/tasks/mobile-e2e-maestro.md, S2): it installs as its own package, next
 * to the normal app, and it is the only build that allows plain HTTP, because
 * the local stack serves `http://127.0.0.1:54321`.
 */
import type { ConfigContext, ExpoConfig } from 'expo/config';

export function buildConfig(
  config: Partial<ExpoConfig>,
  variant: string | undefined,
): Partial<ExpoConfig> {
  if (variant !== 'e2e') {
    return config;
  }
  return {
    ...config,
    name: 'Cotizador E2E',
    android: { ...config.android, package: 'mx.cotizador.app.e2e' },
    plugins: [
      ...(config.plugins ?? []),
      ['expo-build-properties', { android: { usesCleartextTraffic: true } }],
    ],
  };
}

export default ({ config }: ConfigContext): Partial<ExpoConfig> =>
  buildConfig(config, process.env['APP_VARIANT']);
