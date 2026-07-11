import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron';
import renderer from 'vite-plugin-electron-renderer';

export default defineConfig(({ mode }) => {
  // Load every var in .env (the '' prefix disables Vite's VITE_-only filter),
  // so RAWG_API_KEY can be baked into the packaged main-process bundle at build
  // time. This lets shipped apps work with no user configuration.
  const env = loadEnv(mode, process.cwd(), '');
  const rawgApiKey = JSON.stringify(env.RAWG_API_KEY ?? '');

  return {
    plugins: [
      react(),
      electron([
        {
          entry: 'electron/main/index.ts',
          vite: {
            define: { __RAWG_API_KEY__: rawgApiKey },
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
  };
});
