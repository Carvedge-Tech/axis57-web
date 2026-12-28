/// <reference types="vitest/config" />
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base: GitHub Pages serves the site under /<repo>/; override with BASE_URL.
import assistant from './src/data/assistant.json' with { type: 'json' }
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  base: process.env.BASE_URL ?? '/',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'assistant-release',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'assistant.json', source: JSON.stringify(assistant) })
      },
    },
  ],
  build: {
    rolldownOptions: {
      output: {
        // cacheable vendor chunk; the app itself stays small
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/ },
            { name: 'ui', test: /node_modules[\\/](@base-ui|framer-motion|motion-|lucide-react|sonner)/ },
            { name: 'vendor', test: /node_modules/ },
          ],
        },
      },
    },
  },
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
