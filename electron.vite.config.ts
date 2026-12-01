import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const sharedAlias = { '@shared': resolve('src/shared') }

const allowReactRefreshPreambleInDev: Plugin = {
  name: 'allow-react-refresh-preamble-in-dev',
  apply: 'serve',
  transformIndexHtml: (html) => html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
}

export default defineConfig({
  main: {
    resolve: { alias: sharedAlias },
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    resolve: { alias: sharedAlias },
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    resolve: { alias: { ...sharedAlias, '@renderer': resolve('src/renderer/src') } },
    plugins: [react(), tailwindcss(), allowReactRefreshPreambleInDev],
    server: {
      warmup: { clientFiles: ['./src/main.tsx', './src/overlay/overlay-main.tsx', './src/recorder/recorder-main.ts', './src/notetaker/notetaker-main.tsx'] }
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve('src/renderer/index.html'),
          overlay: resolve('src/renderer/overlay.html'),
          recorder: resolve('src/renderer/recorder.html'),
          notetaker: resolve('src/renderer/notetaker.html')
        }
      }
    }
  }
})
