import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // SENTRY_DSN is a public address, so the client may read it. No other SENTRY_ name is exposed.
  envPrefix: ['VITE_', 'SENTRY_DSN'],
  build: {
    // Sentry reads the maps to show real file names and lines. The source is public on GitHub already.
    sourcemap: true,
    rolldownOptions: {
      output: {
        // Split the vendor code out of the app chunk, so no chunk is over 500 kB and the libraries stay cached
        // between deploys. A module goes to the first group that matches it.
        codeSplitting: {
          groups: [
            { name: 'firebase-firestore', test: /node_modules[\\/](@firebase[\\/]firestore|firebase[\\/]firestore)[\\/]/ },
            { name: 'firebase', test: /node_modules[\\/](@firebase|firebase)[\\/]/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.js'],
    globals: true,
    // The rule tests need the Firestore emulator: `npm run test:rules`
    exclude: [...configDefaults.exclude, '.agents/**', 'tests/rules/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      reporter: ['text-summary', 'lcov'],
      // Inside node_modules so the report is never committed or linted
      reportsDirectory: 'node_modules/.coverage',
      // A little under the values measured on 2026-12-23 (79.8 / 69.0 / 76.7 / 83.0), so coverage cannot quietly fall
      thresholds: { statements: 78, branches: 67, functions: 75, lines: 81 },
    },
  },
})
