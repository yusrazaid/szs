// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// Static output → Cloudflare Pages serves dist/ directly.
// Dynamic behaviour (alerts, news, admissions status, forms, WhatsApp webhook)
// lives in /functions (Cloudflare Pages Functions, D1 + R2 bindings).
export default defineConfig({
  site: 'https://szainabschool.com',
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    inlineStylesheets: 'auto',
  },
  vite: {
    plugins: [tailwindcss()],
  },
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'viewport',
  },
});
