import { defineConfig } from 'vitest/config';

// Terpisah dari vite.config.ts agar test tidak memuat plugin Laravel/Wayfinder.
export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/js/**/*.test.ts'],
    },
});
