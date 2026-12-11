import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths, so the build works at a domain root and under a sub-path (GitHub Pages).
  base: './',
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
  },
});
