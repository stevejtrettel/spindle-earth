import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@assets': path.resolve(__dirname, './assets'),
      // the shared art kit (math-art, cloned beside this repo); see demos/art-*
      'math-art-kit': path.resolve(__dirname, '../math-art/kit')
    },
    // one three.js for this repo and the kit
    dedupe: ['three']
  },
  server: { fs: { allow: [__dirname, path.resolve(__dirname, '../math-art')] } }
});
