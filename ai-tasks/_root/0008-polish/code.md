# 0008 part 2. Clean code and structure

**Parent**: [spec.md](spec.md)

## Acceptance criteria

- **AC-1**: source code in `packages/server-core/src`, `packages/shared/src`, `apps/*/src`, `tools/*/src` and `scripts/` follows these rules (from the `clean-code` skill, within the repo rules):
  - a comment explains why (a reason, a trade off, a gotcha, a security note) and is kept wherever the code alone would leave a reader guessing; a comment that says what the next lines do or repeats a name is removed;
  - no history and no spec references in code: no "changed in spec 5", "(spec 7)", "AC-3" or "D-11"; keep the explanation itself in plain words (spec references stay in `AGENTS.md` and `ai-tasks/`);
  - JSDoc on a public export (required by root `AGENTS.md`) is one line; longer reasoning moves to an inline why comment or is dropped when `AGENTS.md` already says it;
  - no commented out code, no unused exports, no dead branches;
  - a function longer than 40 lines (excluding JSX markup and test files) is split, unless splitting hurts reading, logged in `reviews/decisions.md`;
  - names say what they hold; no needless wrappers or indirection.
  `packages/server-core/src/bootstrap.ts` is the reference example. (`review`)
- **AC-2**: no source file is longer than 250 lines, enforced by ESLint `max-lines` (250, skipping blank lines and comments) on `.ts`, `.tsx` and `.mjs`, excluding `*.test.*`, `test/`, `tools/e2e/tests`, `drizzle/`, and the shadcn CLI files in `apps/web/src/shared/ui`. `packages/shared/src/index.ts` re-exports per area instead of documenting every contract twice. (`script`: `pnpm lint`)
- **AC-3**: backend structure holds: every business file lives in its module, every technical file in an `infrastructure/` folder; each module keeps controller, service, repository, schema and `domain/` roles apart; a module or infrastructure folder with several files of one sub area groups them in a folder. Moves are listed in `reviews/decisions.md`. (`review`, lint boundaries green)
- **AC-4**: the web app follows FSD 2.1 (pages first) consistently: code used by one page lives in that page's segments (`ui/` split into small components, `api/` for its queries and mutations, `model/` for form schemas and state, `lib/` for page helpers); code used by two or more pages lives in the lowest fitting layer (an action in `features/`, a business thing in `entities/`, a composed block in `widgets/`); no duplicated or near copied code across pages; nothing without business meaning sits in a page or entity (it goes to `shared/`). `apps/web/AGENTS.md` states the rule once. (`script`: Steiger green with every recommended rule on, plus `review`)
- **AC-5**: behavior is unchanged by this part. (`test`: every Vitest test and Playwright journey passes)

## Constraints

- This part never changes SQL (queries, indexes, migrations), error codes, HTTP response shapes, zod contracts or UI copy. Moving a repository query to another file unchanged is fine; any edit to its text is logged in `reviews/decisions.md` with why.
- Public import surfaces (`index.ts` of modules, infrastructure folders and slices) keep exporting what their users import.

## Left to the builder

Which files to split and how, folder names inside a module or page, and the order of the work.
