// Build variant for a standalone web preview (not for CrazyGames): three.js and the fonts are
// loaded from public CDNs instead of being bundled, and the CrazyGames SDK tag is left out.
// Usage: npx vite build --config dev/vite.artifact.config.js
import { defineConfig } from 'vite';
import { fileURLToPath } from 'url';

const root = fileURLToPath(new URL('..', import.meta.url));
const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.187.0/';

export default defineConfig({
  root,
  base: './',
  build: {
    outDir: 'dist-preview',
    emptyOutDir: true,
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
    rollupOptions: { external: ['three', /^three\/examples\/jsm\//] },
  },
  plugins: [{
    name: 'preview-cdn',
    enforce: 'pre',
    resolveId(id) { if (id.startsWith('@fontsource/')) return '\0empty.css'; return null; },
    load(id) { if (id === '\0empty.css') return ''; return null; },
    transformIndexHtml(html) {
      return html
        .replace(/\s*<script src="https:\/\/sdk\.crazygames\.com[^"]*"><\/script>/, '')
        .replace('</title>', `</title>
  <script type="importmap">{"imports":{"three":"${THREE_CDN}build/three.module.js","three/examples/jsm/":"${THREE_CDN}examples/jsm/"}}</script>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Fredoka:wght@400;600&family=Luckiest+Guy&display=swap">`);
    },
  }],
});
