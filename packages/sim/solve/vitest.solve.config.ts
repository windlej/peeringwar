import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['packages/sim/solve/**/*.solve.ts'], testTimeout: 600000 } });
