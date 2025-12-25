// vite.config.ts

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    host: true,
    // === ADDED PROXY CONFIGURATION ===
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000', // Matches your Flask backend port
        changeOrigin: true, 
        secure: false, // Use false if your backend isn't using HTTPS
      },
    },
    // =================================
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
})