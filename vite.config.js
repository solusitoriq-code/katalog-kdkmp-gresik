import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createWilayahPrerenderPlugin } from './scripts/prerenderWilayahHtml.js'

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), '')
  const mergedEnv = { ...fileEnv, ...process.env }

  return {
    plugins: [
      react(),
      tailwindcss(),
      createWilayahPrerenderPlugin({ env: mergedEnv }),
    ],
    esbuild: {
      jsx: 'automatic',
    },
    test: {
      environment: 'node',
    },
  }
})
