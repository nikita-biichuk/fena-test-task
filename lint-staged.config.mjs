// Runs on staged files only: format first, then lint what ESLint understands.
export default {
  '*.{ts,tsx,mts,cts,js,mjs,cjs}': [
    'prettier --write',
    'eslint --max-warnings 0 --no-warn-ignored',
  ],
  '*.{json,md,yml,yaml,css,html}': ['prettier --write'],
};
