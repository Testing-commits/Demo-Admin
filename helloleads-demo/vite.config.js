import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  base: './',
  // Windows may hold a just-downloaded HTML file locked while the browser saves it.
  server: { watch: { ignored: ['**/HelloLeads-*.html', '**/HelloLeads-Animation*'] } },
  build: { rollupOptions: { input: {
    viewer: fileURLToPath(new URL('./index.html', import.meta.url)),
    admin: fileURLToPath(new URL('./admin.html', import.meta.url)),
  } } },
});
