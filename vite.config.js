import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import jobSearchApi from './jobsearch-api.js'
import phoneRemote from './phone-remote.js'

// Dev server: index.html is the redesigned app (app/js, reads and writes the files through jobsearch-api.js);
// classic.html is the previous React version.
// The build packs only the classic version into one self-contained file (dist/classic.html):
// the redesigned app needs the dev server, because it reads and writes the files.
export default defineConfig({
  // phoneRemote comes first: its gate refuses any request from another device unless phone access is on and the PIN is right.
  plugins: [phoneRemote(), react(), viteSingleFile(), jobSearchApi()],
  base: './',
  build: { rollupOptions: { input: 'classic.html' } },
  // PORT and HOST can be set from the environment. HOST=0.0.0.0 opens it to the home Wi-Fi (phone), still behind the phone-remote.js gate.
  server: { port: Number(process.env.PORT) || 5180, strictPort: true, host: process.env.HOST || '127.0.0.1', allowedHosts: ['.local'] },
  preview: { port: 5181 },
})
