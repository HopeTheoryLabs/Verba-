import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const VIRTUAL_PWA_ID = 'virtual:pwa-register';
const RESOLVED_VIRTUAL_PWA_ID = '\0virtual:pwa-register';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'vitest-virtual-pwa-stub',
      resolveId(id) {
        if (id === VIRTUAL_PWA_ID) return RESOLVED_VIRTUAL_PWA_ID;
        return null;
      },
      load(id) {
        if (id === RESOLVED_VIRTUAL_PWA_ID) {
          return 'export function registerSW() { return async () => {}; }';
        }
        return null;
      },
    },
  ],
  define: {
    __APP_VERSION__: JSON.stringify('2.0.0'),
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    globals: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/utils/**/*.ts', 'src/server/**/*.ts', 'src/components/**/*.tsx'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/vite-env.d.ts'],
    },
  },
});
