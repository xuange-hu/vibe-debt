import { defineConfig } from 'tsup'

export default defineConfig({
  entry: { index: 'src/cli.ts' },
  format: ['esm'],
  target: 'node18',
  platform: 'node',
  sourcemap: true,
  clean: true,
  minify: false,
  banner: { js: '#!/usr/bin/env node' },
})
