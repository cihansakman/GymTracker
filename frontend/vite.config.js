import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5281,
    strictPort: true,
    proxy: { '/api': process.env.API_TARGET || 'http://localhost:8280' },
  },
  test: { include: ['src/**/*.test.js'] },
})
