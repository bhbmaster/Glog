import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: './',
  plugins: [react()],
  // A same-origin preview must cache the same response for a service worker's
  // prefetch and a later module request, even if their Origin headers differ.
  preview: { cors: false },
  build: {
    target: 'es2022',
    assetsInlineLimit: 100000,
    chunkSizeWarningLimit: 950,
    rollupOptions: { output: { manualChunks: { react: ['react', 'react-dom/client'] } } },
  },
})
