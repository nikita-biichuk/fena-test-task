// lint-as: apps/api/src/main.ts
// expect: no-restricted-syntax
export const port = Number(process.env['PORT'] ?? 3000);
