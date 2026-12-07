import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {fileURLToPath} from 'node:url';
export default defineConfig({ resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url))}}, plugins: [react(),tailwindcss()], server: { port: 5173, strictPort: true, proxy: { '/api': process.env.NOVATECX_API_TARGET??'http://127.0.0.1:3000' } } });

