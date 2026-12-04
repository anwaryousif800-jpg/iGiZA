import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'edu.giza.quality.assistant',
  appName: 'وحدة الجودة - معهد الجيزة',
  webDir: 'dist',
  server: {
    // HTTPS scheme on Android ensures microphone (getUserMedia) and Firebase Auth work properly
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com'],
    },
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#FFFFFF',
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#FFFFFF',
  },
};

export default config;
