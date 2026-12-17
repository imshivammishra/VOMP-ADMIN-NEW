// Developed by Builtify.

const path = require('node:path');
const { createRequire } = require('node:module');

const sharedRequire = createRequire(path.resolve(__dirname, '../New Vomp Main/package.json'));
const r = (name) => { try { return require(name); } catch { return sharedRequire(name); } };

const js = r('@eslint/js');
const tsPlugin = r('@typescript-eslint/eslint-plugin');
const tsParser = r('@typescript-eslint/parser');
const prettier = r('eslint-config-prettier');
const importPlugin = r('eslint-plugin-import');
const reactPlugin = r('eslint-plugin-react');
const reactHooksPlugin = r('eslint-plugin-react-hooks');

module.exports = [
  { ignores: ['.eslintrc.cjs', 'dist/**', '**/dist/**', 'node_modules/**', 'coverage/**', 'server/data/**', 'server/uploads/**', 'public/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaFeatures: { jsx: true }, ecmaVersion: 2022, sourceType: 'module' },
      globals: { window:'readonly', document:'readonly', navigator:'readonly', localStorage:'readonly', sessionStorage:'readonly', fetch:'readonly', URL:'readonly', URLSearchParams:'readonly', FormData:'readonly', Blob:'readonly', File:'readonly', HTMLElement:'readonly', HTMLInputElement:'readonly', HTMLTextAreaElement:'readonly', HTMLSelectElement:'readonly', HTMLDivElement:'readonly', HTMLButtonElement:'readonly', HTMLFormElement:'readonly', KeyboardEvent:'readonly', MouseEvent:'readonly', Event:'readonly', setTimeout:'readonly', clearTimeout:'readonly', setInterval:'readonly', clearInterval:'readonly', console:'readonly', AbortController:'readonly', ResizeObserver:'readonly', IntersectionObserver:'readonly', requestAnimationFrame:'readonly', cancelAnimationFrame:'readonly', CustomEvent:'readonly', confirm:'readonly', alert:'readonly', prompt:'readonly', Response:'readonly', Headers:'readonly', Request:'readonly', Image:'readonly', DOMParser:'readonly', MutationObserver:'readonly', performance:'readonly' },
    },
    plugins: { '@typescript-eslint': tsPlugin, import: importPlugin, react: reactPlugin, 'react-hooks': reactHooksPlugin },
    settings: { react: { version: 'detect' } },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      ...reactPlugin.configs.recommended.rules,
      ...reactPlugin.configs['jsx-runtime'].rules,
      ...reactHooksPlugin.configs.recommended.rules,
      ...prettier.rules,
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports', prefer: 'type-imports' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-undef': 'off',
      'react/prop-types': 'off',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    files: ['server/**/*.{js,mjs,cjs}'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { console:'readonly', process:'readonly', Buffer:'readonly', URL:'readonly', URLSearchParams:'readonly', setTimeout:'readonly', clearTimeout:'readonly', setInterval:'readonly', clearInterval:'readonly', fetch:'readonly', Headers:'readonly', Request:'readonly', Response:'readonly', __dirname:'readonly', __filename:'readonly', module:'readonly', require:'readonly' } },
    rules: { 'no-console': 'off', 'no-undef': 'off', 'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }] },
  },
  {
    files: ['**/*.cjs', 'postcss.config.cjs', 'tailwind.config.cjs', 'eslint.config.cjs', 'packages/config/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { module:'readonly', require:'readonly', __dirname:'readonly', process:'readonly', console:'readonly' } },
    rules: { 'no-undef': 'off' },
  },
  {
    files: ['vite.config.ts'],
    languageOptions: { parser: tsParser, ecmaVersion: 2022, sourceType: 'module', globals: { __dirname:'readonly', process:'readonly', console:'readonly' } },
    plugins: { '@typescript-eslint': tsPlugin },
    rules: { 'no-undef': 'off' },
  },
];
