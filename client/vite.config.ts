import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    // Split large third-party libs into their own long-term-cacheable chunks
    // so a page change doesn't force users to re-download vendor code.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('react-router') || id.includes('react-dom') || /[\\/]react[\\/]/.test(id)) return 'react-vendor';
          if (id.includes('@tanstack') || id.includes('axios')) return 'query-vendor';
          if (id.includes('recharts') || id.includes('d3-')) return 'chart-vendor';
          if (id.includes('@tiptap') || id.includes('prosemirror')) return 'editor-vendor';
          if (id.includes('framer-motion') || /[\\/]motion[\\/]/.test(id)) return 'motion-vendor';
          if (id.includes('jspdf')) return 'pdf-vendor';
          if (id.includes('@supabase')) return 'supabase-vendor';
        },
      },
    },
    chunkSizeWarningLimit: 900,
  },
})
