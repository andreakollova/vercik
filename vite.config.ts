
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    // Odstránili sme minify: 'terser', Vite teraz automaticky použije esbuild, ktorý je v balíku
  },
});
