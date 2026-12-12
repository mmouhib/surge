import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const API = process.env.SURGE_API || 'http://127.0.0.1:8787'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: API },
      '/ws': { target: API.replace('http', 'ws'), ws: true }
    }
  },
  build: { chunkSizeWarningLimit: 900 }
})
