import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'dev.facet.idle',
  appName: 'Facet',
  webDir: 'dist',
  // Native builds load the local bundle; the web build (BASE_PATH) is for Pages only.
  server: { androidScheme: 'https' },
  ios: { contentInset: 'never', scrollEnabled: false },
  android: { allowMixedContent: false },
};

export default config;
