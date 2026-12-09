import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Native wrapper config. App id is permanent once a store record exists: change it
 * here, in android/app/build.gradle (applicationId, namespace) and in the iOS
 * PRODUCT_BUNDLE_IDENTIFIER before the first upload, never after.
 */
const BG = '#0b0a12'; // --bg in src/ui/styles/tokens.css

const config: CapacitorConfig = {
  appId: 'dev.facet.idle',
  appName: 'Facet',
  webDir: 'dist',
  // Native builds load the local bundle; the web build (BASE_PATH) is for Pages only.
  server: { androidScheme: 'https' },
  backgroundColor: BG,
  ios: { contentInset: 'never', scrollEnabled: false, backgroundColor: BG },
  android: { allowMixedContent: false, backgroundColor: BG },
  plugins: {
    // Hidden from JS (src/ui/platform/splash.ts) after first paint, so no blank flash.
    SplashScreen: {
      launchAutoHide: false,
      launchShowDuration: 3000,
      launchFadeOutDuration: 250,
      backgroundColor: BG,
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: false,
      splashImmersive: false,
    },
    // Edge-to-edge: the web view draws under the bars and the shell pads with
    // env(safe-area-inset-*); light icons on the dark field.
    StatusBar: { overlaysWebView: true, style: 'DARK' },
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'DARK' },
  },
};

export default config;
