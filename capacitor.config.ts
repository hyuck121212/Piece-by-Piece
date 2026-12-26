import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.hyuck121212.piecebypiece',
  appName: 'Piece by Piece',
  webDir: 'dist',
  backgroundColor: '#dce5e0',
  android: { backgroundColor: '#dce5e0', allowMixedContent: false },
  ios: { backgroundColor: '#dce5e0', contentInset: 'never' },
};
export default config;
