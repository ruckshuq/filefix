import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { buildCsp } from './scripts/security.ts';

// Injects a Content-Security-Policy <meta> tag into the production HTML only
// (the dev server needs inline scripts for hot reload). Hosts that support
// response headers also get the same policy from public/_headers / vercel.json.
function cspMeta(env: Record<string, string>): Plugin {
  return {
    name: 'filefix-csp-meta',
    apply: 'build',
    transformIndexHtml(html) {
      const csp = buildCsp(env, { meta: true });
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`,
      );
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (!env.VITE_SITE_URL) env.VITE_SITE_URL = process.env.VITE_SITE_URL = 'https://filefix.app';
  env.VITE_SITE_URL = process.env.VITE_SITE_URL = env.VITE_SITE_URL.replace(/\/$/, '');
  // Sub-path hosting (e.g. GitHub Pages at /filefix/): set VITE_BASE=/filefix/
  const base = (env.VITE_BASE || process.env.VITE_BASE || '/').replace(/\/?$/, '/');
  return {
    base,
    plugins: [react(), tailwindcss(), cspMeta(env)],
    optimizeDeps: { exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'] },
    worker: { format: 'es' },
    build: {
      target: 'es2022',
      sourcemap: false,
      chunkSizeWarningLimit: 600,
    },
  };
});
