# How I used AI

I believe current AI models are very strong and much better than humans at writing code. So the AI writes most of the code, and I own the requirements, the decisions and the final review.

I trust the model with the implementation, but I give it clear acceptance criteria. A spec says what must be true when the work is done and what limits it must respect. It does not say how to build it: no list of files to touch, no line by line changes. The model picks the design and the files, and the acceptance criteria tell both of us when the work is finished.

I work with my own set of reusable AI workflows (skills), one for each step:

```mermaid
flowchart LR
    A[Requirements → spec] --> B[Independent spec review]
    B --> C[My spec review]
    C --> D[Build loop: code, checks, code reviews]
    D --> E[I test and list fixes]
    E --> F[Next spec]
```

1. **Requirements.** I describe the feature, and the AI writes a spec: the outcome, acceptance criteria, constraints and non-goals. Each acceptance criterion is something you can check, and says how it gets checked (a test, a script or a manual check).
2. **Spec review.** For complex specs, an independent model reviews the spec and I fix what it finds. Then I review it myself.
3. **Build loop.** The AI builds the spec, then automatic checks run (lint, types, tests, build). After that, code reviews and fix rounds run. The model that wrote the code never approves it. An independent one reviews it, and I make the final call.
4. **My testing.** I run the app, read the code, and list the fixes and nits I want.
5. When everything is done, I merge and move to the next spec.

I don't wait for one spec to finish before starting the next. While the AI builds one spec, I write and review the next one. Specs that don't depend on each other run in parallel, each on its own branch. Specs that do depend on each other run in order, because each builds on the previous one.

The specs, review reports and decision logs are in `ai-tasks/_root/`.

## Examples

- **Spec, constraints only.** "When a payment and the expiry run at the same moment, exactly one wins." How to achieve it was left to the AI (`0005-payments-and-lifecycle/spec.md`).
- **The review caught real bugs.** An idempotency key could be reused with a different request body after a timeout, and an expiry job that fired early was silently dropped. Both were fixed with tests.
- **My call.** A review found that a payment was still accepted just after the deadline. The fix reversed an earlier decision, so it was left to me. I accepted it.
- **My nits.** After seeing the first UI, I changed the main colour to navy and asked for the currency to be shown next to the amounts in emails.
- **Final check.** Before submission, a different model reviewed the whole app against the brief. It found, among other things, that these docs were missing.
