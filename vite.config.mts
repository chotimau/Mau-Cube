import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const RENDERER_ROOT = fileURLToPath(new URL('./src/renderer', import.meta.url));
const RENDERER_OUT = fileURLToPath(new URL('./dist/renderer', import.meta.url));

// Strict policy for packaged builds. Development builds use the Vite dev server,
// which injects inline scripts for hot reload, so the policy is only added at build time.
const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

function productionContentSecurityPolicy(): Plugin {
  let isBuild = false;
  return {
    name: 'mau-cube-production-csp',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!isBuild) {
          return html;
        }
        const meta = `<meta http-equiv="Content-Security-Policy" content="${PRODUCTION_CSP}" />`;
        return html.replace('<head>', `<head>\n    ${meta}`);
      },
    },
  };
}

export default defineConfig({
  root: RENDERER_ROOT,
  base: './',
  plugins: [react(), productionContentSecurityPolicy()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: RENDERER_OUT,
    emptyOutDir: true,
    target: 'es2022',
  },
});
