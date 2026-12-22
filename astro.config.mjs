// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://sunbee.cz',
  // Jedna adresa pro každou stránku: /faq (ne i /faq/) – sedí s odkazy, canonical i sitemapou.
  trailingSlash: 'never',
  vite: {
    plugins: [tailwindcss()]
  },
  integrations: [sitemap()],
  adapter: vercel()
});
