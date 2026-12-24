import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

/** GitHub Pages serves from /<repo-name>/; keep in sync with the repo name. */
const REPO_BASE = '/dowhen/';

export default defineConfig(({ command, isPreview }) => ({
  base: process.env.VITE_BASE ?? (command === 'build' || isPreview ? REPO_BASE : '/'),
  plugins: [tailwindcss(), svelte()],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
}));
