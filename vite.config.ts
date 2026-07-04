import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron';
import renderer from 'vite-plugin-electron-renderer';

export default defineConfig({
  plugins: [
    react(),
    electron([
      {
        entry: 'electron/main/index.ts',
        vite: {
          build: {
            outDir: 'dist-electron/main',
            rollupOptions: { external: ['better-sqlite3', 'electron-log', 'electron-updater'] },
          },
        },
      },
      {
        entry: 'electron/preload/index.ts',
        vite: { build: { outDir: 'dist-electron/preload' } },
      },
    ]),
    renderer(),
  ],
  build: {
    outDir: 'dist',
  },
});
