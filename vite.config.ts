import { defineConfig } from 'vitest/config'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react(), tailwind()],
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
})
