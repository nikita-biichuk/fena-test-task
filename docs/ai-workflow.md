# How I used AI

I believe current AI models are very strong and much better than humans at writing code. So the AI writes most of the code, and I own the requirements, the decisions and the final review.

I use spec-driven development: every feature starts as a written spec, and the code is built from it. I trust the model with the implementation, but I give it clear acceptance criteria. A spec says what must be true when the work is done and what limits it must respect. It does not say how to build it: no list of files to touch, no line by line changes. The model picks the design and the files, and the acceptance criteria tell both of us when the work is finished.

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

Excerpts from my sessions, lightly edited for typos and length.

**Designing the audit log**

> **Me:** Why do we need both `target_id` and `order_id`? And maybe put the fields that are not common into the metadata, for example IP and user agent, which only exist for auth.
>
> **AI:** You're right on both counts. The rule: a field is a column only if you filter or index on it. Everything else goes in `metadata`. [...] If an event relates to an order, the target is the order. Then the order timeline is one indexed query.

The table kept one generic target, and `metadata` got a typed shape per action in `packages/shared`.

**Suspended accounts at login**

> **Me:** If a suspended user types their email and we say right away that the account is blocked, an attacker can find out which accounts exist. So we should still answer "we sent you a link", and only say the account is suspended after the link is opened.
>
> **AI:** Your idea is right. The login page must answer exactly the same for every email. One small change: for a suspended account, send an email saying "your account is suspended" instead of a login link. The response stays identical, and no login token is ever created for a blocked account.

**Refunds that can be demoed**

> **Me:** I think the admin should approve a refund, and then have demo buttons like for payments: the refund fails or succeeds.
>
> **AI:** Agreed. The customer requests, the admin approves, then picks Simulate refund success or failure. The worker processes the job, so refunds still show background processing, but the outcome is chosen on purpose.

**Some nits after trying the app**

> **Me:** For the order field, use the Combobox from shadcn, so it is searchable and loads more orders as you scroll.
>
> **Me:** Make the email messages more beautiful, matching the app theme.
>
> **Me:** For destructive actions we should show a confirm dialog.
>
> **Me:** When an admin page has a lot of content, the sidebar scrolls with it. It should stay fixed and only the content should scroll.

Each nit was added to the current spec as an acceptance criterion, built, and reviewed like any other change.
