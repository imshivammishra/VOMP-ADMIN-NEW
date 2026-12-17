// Developed by Builtify.

/** ESLint config for Node services (api). */
/** @type {import("eslint").Linter.Config} */
module.exports = {
  extends: ['./base.cjs'],
  env: { node: true },
  rules: {
    'no-console': 'error', // api must use pino logger; never console
  },
};
