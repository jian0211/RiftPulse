import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
  ...fsd.configs.recommended,
  {
    files: ['./apps/web/src/**'],
    rules: {
      'fsd/insignificant-slice': 'warn',
    },
  },
]);
