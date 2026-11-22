import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

// Local M1 toy (no Devvit backend), reachable from a phone on the same Wi-Fi:
// `npm run toy`, then open the "Network" URL + /toy.html on the phone.
export default defineConfig({
  root: 'src/client',
  plugins: [react(), tailwind()],
  server: { host: true, port: 5173 },
});
