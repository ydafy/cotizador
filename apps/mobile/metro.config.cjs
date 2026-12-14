// Expo's default config plus Sentry Debug IDs, so the source maps uploaded per
// build match the bundle. Expo detects the monorepo root on its own.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

/** @type {import('expo/metro-config').MetroConfig} */
module.exports = getSentryExpoConfig(__dirname);
