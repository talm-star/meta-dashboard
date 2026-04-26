import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/sf-login': {
        target: 'https://login.salesforce.com',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/sf-login/, ''),
      },
      '/sf-api': {
        target: 'https://marble.my.salesforce.com',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/sf-api/, ''),
      },
      '/tableau-api': {
        target: 'https://dub01.online.tableau.com',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/tableau-api/, ''),
      },
    },
  },
})
