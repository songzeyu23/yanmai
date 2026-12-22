import { build } from 'vite'

// Run behind the local API server. Never inject server secrets into the client.
const demo = process.argv.includes('--demo')
await build({
  base: './',
  plugins: demo
    ? [
        {
          name: 'yanmai-showcase',
          transformIndexHtml: {
            order: 'pre',
            handler: (html) =>
              html
                .replace('/src/main.tsx', '/src/showcase/index.tsx')
                .replace('<title>', '<title>在线体验 · '),
          },
        },
      ]
    : [],
  envDir: false,
  build: {
    outDir: demo ? 'docs' : 'dist',
    license: { fileName: 'THIRD-PARTY.md' },
    modulePreload: false,
    cssCodeSplit: false,
    rolldownOptions: { output: { codeSplitting: false } },
    chunkSizeWarningLimit: 1500,
  },
})
