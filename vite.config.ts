import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

export default defineConfig({
  plugins: [react(), {
    name: 'offline-build',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const assets = ['/', '/icon.svg', '/app.webmanifest', ...Object.keys(bundle).map(name => '/' + name)]
      const template = readFileSync('src/service-worker.js', 'utf8')
      const version = createHash('sha256').update(assets.join('|')).update(template)
        .update(readFileSync('public/icon.svg')).update(readFileSync('public/app.webmanifest'))
        .update(readFileSync('index.html')).digest('hex').slice(0, 16)
      this.emitFile({ type: 'asset', fileName: 'sw.js',
        source: template.replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(assets)) })
    },
  }],
  build: { target: 'es2020' },
  test: { include: ['tests/**/*.test.ts'] },
})
