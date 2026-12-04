# packages/shared

## Overview

Code that the backend and the web app both use: zod 4 schemas, their inferred types, typed audit actions, and money and VAT helpers. One entry point, `src/index.ts`, consumed as TypeScript source.

## Commands

```bash
pnpm --filter @fena/shared test
pnpm --filter @fena/shared typecheck
```

## Conventions

- Define each contract once as a zod schema and export its type with `z.infer`. Neither side redefines it.
- Pure TypeScript only: no Node APIs (its tsconfig has no Node types, so typecheck fails), no NestJS, no React.
- Imports nothing from `apps/` or `packages/server-core` (lint enforced).
- Consumers import only `@fena/shared`, never a subpath.

## Related specs

- `ai-tasks/_root/0001-scaffold/spec.md`

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
