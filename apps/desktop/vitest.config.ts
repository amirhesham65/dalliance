import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Separate from vite.config.ts so tests never start Electron
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'electron/**/*.test.ts'],
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Tests that render the whole app and type into it take a few seconds on CI's macOS and Windows runners,
    // past Vitest's default of 5. A test that really hangs still fails
    testTimeout: 15_000,
  },
})
