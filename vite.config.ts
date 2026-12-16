import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://yunmo-universe.github.io",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://yunmo-universe.github.io",
  "connect-src 'self' https://api.github.com https://raw.githubusercontent.com https:",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "base-uri 'self' https://yunmo-universe.github.io",
  "form-action 'none'",
  "frame-src 'self' https://yunmo-universe.github.io",
  "object-src 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'yunmo-csp',
    apply: 'build',
    transformIndexHtml(html) {
      if (html.includes('Content-Security-Policy')) return html;
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), contentSecurityPolicy()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
});
