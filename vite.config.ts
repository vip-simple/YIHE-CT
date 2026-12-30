import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5176,
    proxy: {
      '/api': {
        // 本地联调：VITE_API_TARGET=http://127.0.0.1:8788 npm run dev（配合 npm run pages:dev）
        target: process.env.VITE_API_TARGET || 'https://yihe-ct.pages.dev',
        changeOrigin: true,
      },
    },
  },
})