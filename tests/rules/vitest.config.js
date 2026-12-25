import { defineConfig } from 'vitest/config'

// For `npm run test:rules`, which starts the Firestore emulator first. The other suites mock Firebase instead.
export default defineConfig({
  test: {
    root: process.cwd(),
    environment: 'node',
    include: ['tests/rules/**/*.test.js'],
  },
})
