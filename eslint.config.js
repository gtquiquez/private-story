import js from '@eslint/js';
import ts from 'typescript-eslint';
import astro from 'eslint-plugin-astro';

export default [
  { ignores: ['dist/**', '.astro/**', 'playwright-report/**', 'test-results/**'] },
  { ...js.configs.recommended, files: ['**/*.{js,mjs}'] },
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { globals: {
      process: 'readonly', console: 'readonly', Buffer: 'readonly', URL: 'readonly',
      TextEncoder: 'readonly', TextDecoder: 'readonly', crypto: 'readonly',
      atob: 'readonly', btoa: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly',
    } },
  },
  ...ts.configs.recommended,
  ...astro.configs['flat/recommended'],
];
