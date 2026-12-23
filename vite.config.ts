import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), tailwind()],
  build:
    mode === 'portable'
      ? {
          write: false,
          assetsInlineLimit: 1000000,
          rollupOptions: { output: { inlineDynamicImports: true } },
        }
      : {
          rollupOptions: {
            output: {
              manualChunks(id) {
                if (id.includes('@codemirror') || id.includes('/codemirror/')) return 'editor'
                if (id.includes('node_modules') && /\/(react|react-dom|scheduler)\//.test(id)) return 'react'
              },
            },
          },
        },
}))
