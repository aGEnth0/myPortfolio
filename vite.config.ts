import { cpSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The photos and content/series.js stay where they always were, at the root of the repository,
// so adding a series is still: drop the files into photos/<id>/ and add an entry to series.js.
// In dev Vite serves them from the root; at build time they are copied next to the app.
function copyContent(): Plugin {
  return {
    name: 'copy-portfolio-content',
    apply: 'build',
    closeBundle() {
      for (const dir of ['photos', 'content']) {
        const from = resolve(__dirname, dir)
        if (existsSync(from)) cpSync(from, resolve(__dirname, 'dist', dir), { recursive: true })
      }
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), copyContent()],
  resolve: { alias: { '@': resolve(__dirname, 'src') } },
})
