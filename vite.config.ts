import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { devvit } from '@devvit/start/vite';

// No client source maps: they were 5 MB of the upload and nothing on Reddit reads them.
export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    devvit({ client: { build: { sourcemap: false } } }),
  ],
});
