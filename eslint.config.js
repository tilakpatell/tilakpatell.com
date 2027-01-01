import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'

export default [
  { ignores: ['dist', 'scripts/.cache', 'scripts/health/fixtures', 'scripts/fixtures', '.claude', '.agents', 'lab', 'wasm/*/target', 'src/lib/wasm/*/*.js', 'proofs/.lake'] },
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: { ...globals.es2021, ...globals.browser },
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    settings: { react: { version: '19.3' } },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      'react/prop-types': 'off',
      'react/jsx-no-target-blank': 'off',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['*.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.es2021, ...globals.node } },
    rules: { ...js.configs.recommended.rules },
  },
  {
    // Standalone Vite preview mount entrypoints under scripts/preview/ (never app HMR modules).
    files: ['scripts/preview/**/*.jsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  {
    // Astra's renderer, the site's own since 2026-12-15 (docs/stack/astra.md): linted as everything is,
    // but for the five rules its code broke as it came from Astra's repository. Cleaned as it is worked on;
    // a change here takes a rule off this list once its folder holds to it.
    files: ['src/astra/**/*.js'],
    rules: { 'no-unused-vars': 'off', 'no-loss-of-precision': 'off', 'no-case-declarations': 'off', 'no-empty': 'off' },
  },
]
