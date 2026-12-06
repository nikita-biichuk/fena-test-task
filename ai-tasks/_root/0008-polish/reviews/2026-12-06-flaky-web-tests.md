# Flaky web tests under the full `pnpm test` load, 2026-12-06

**Branch**: feat/polish-2 at ea216b6
**Scope**: diagnosis only, no code changed
**Verdict**: three test races with one root cause, plus a test timeout that is too low for the web project under load. No app bug.

## Summary

All three reported failures come from one pattern. A test waits on `router.state` (or on the request log) and then reads, or presses, the DOM as if React had already rendered that router state. It has not, necessarily. `RouterProvider` (react-router 8.5.3, `dist/development/lib/components.js`, `setState`) applies every router state change inside `React.startTransition`. `router.state` changes first, synchronously, at the end of the navigation. The DOM catches up later, in a concurrent render that the React Scheduler runs in 5 ms slices, each one yielding through `setImmediate`.

`waitFor` checks its callback when the DOM mutates and every 50 ms. On an idle machine the transition commits within the 50 ms poll, so the next line sees the new DOM. Under `pnpm test` the web jsdom workers share the CPU with the api, worker and server-core integration projects (Testcontainers Postgres, Redis and Mailpit) and the ESLint-driven lint-tests. The transition then takes longer than one poll. `waitFor` passes on `router.state` while the screen still shows the previous state, and the next synchronous assertion or press acts on stale DOM.

The pagination work did not cause it. The orders failure is on the Status select after Clear filters, not on the pager. The keyed status span and the focus effect add only a little render work. The settings test has the same race and predates the branch. The earlier fix, which waited for Next to be enabled, was a fix for the same family.

Separately, the web project runs with Vitest's default `testTimeout` of 5000 ms, which equals the `asyncUtilTimeout` of 5000 ms in `test/setup.ts`. Two long journeys and several first visits of a lazy admin route take 5 to 8 s under load with every assertion passing, so they also fail on the test timer alone.

## How it was reproduced

1. **Under real load.** I ran the whole web project while 32 to 40 busy loops kept all 16 cores busy (`pnpm exec vitest run --project web`):
   - With the default 5 s test timeout, in 2 runs: the orders test `Test timed out in 5000ms` twice, `admin-product-create` "creates a product with the picked icon..." timed out twice, and `admin-settings-tabs.test.tsx:47:54` failed once with `aria-selected="false"`.
   - With `--testTimeout=30000`, in 8 runs, which removes the timer so only the races are left: `admin-lists.test.tsx:187:62` failed twice ("Expected Any status, Received Expired"). `admin-settings-tabs.test.tsx:47:54` failed once. `admin-settings-tabs.test.tsx:166:60` failed twice ("expected 'REPLACE' to be 'PUSH'", after the full 5 s `waitFor`).
   - The two flaky files alone under the same load (2 workers) passed 3 times out of 3. The load only bites when many workers compete.
2. **Deterministically.** I used a scratch copy of both files, run through a scratch Vitest config with the same Vite config and setup. A setup file loaded before React replaces `setImmediate` with an 80 ms `setTimeout`. That makes every Scheduler slice, and so every transition render, slower than the 50 ms poll of `waitFor`. All 44 tests of both files then pass except exactly the three reported ones, at the same lines: 187:62, 47:54 and 166:60. With the fixes below applied to the copies, the three pass in 3 runs out of 3 under the same slowed Scheduler, and all 44 pass without it.
3. **Timings.** On an idle machine, web project alone: the orders journey takes 2529 ms and product create takes 2246 ms. The first test of `admin-lists` takes 1792 ms, which is the cold lazy route transform. The other tests take about 0.3 to 0.9 s. Under load the worst cases seen were 7798 ms for the orders journey, 7014 ms for product create, 5396 ms for "lists orders, with the order number linking to its detail", 4972 ms for `toast-errors` "says the shared text for a 429", and 4648 ms for the admin order detail.

## 1. `admin-lists.test.tsx` > admin orders list > "sends the filters, search, sort and cursor to the server and keeps them in the URL"

**Failing line**: `apps/web/test/routes/admin-lists.test.tsx:187`

```ts
fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
await waitFor(() => expect(router.state.location.search).not.toContain('status='));   // 186
expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Any status'); // 187
```

**Root cause**: this is a race in the test. Clear filters navigates. `requireSession` answers from the cached `me` query (`staleTime` 60 s), so `router.state.location` flips after a few microtasks. The Status select reads its value from `useSearchParams` and only shows "Any status" once the transition render commits. Line 186 waits for the router, not for the render, so line 187 can read the previous value. The failure message proves it: "Received: Expired", which is the filter set at line 165, still on screen. The `SearchField` on line 188 resets in the same render (it derives its state from props during render), so it is safe once 187 waits.

**Fix**: wait for the control, then check the URL, which is already ahead of it:

```ts
fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
await waitFor(() =>
  expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Any status'),
);
expect(router.state.location.search).not.toContain('status=');
```

**Status**: fixed

**Second failure mode, CPU starvation**: the same test also fails on the 5 s test timer under load (see section 4). It is the longest journey in the suite: about 14 URL changes, two Radix selects, two calendars, a search, Back and a sort. It takes 2.5 s on an idle machine and 5.2 to 7.8 s under load, with every assertion passing. In run 1 it failed at 3379 ms, which was the race, not the timer.

## 2. `admin-settings-tabs.test.tsx` > "keeps the open tab in the URL, so Back and a reload come back to it"

**Failing line**: `apps/web/test/routes/admin-settings-tabs.test.tsx:47`

```ts
openTab('Tax');
await waitFor(() => expect(router.state.location.search).toBe('?tab=tax'));                    // 46
expect(screen.getByRole('tab', { name: 'Tax' })).toHaveAttribute('aria-selected', 'true');   // 47
```

**Root cause**: this is the same race in the test. `AdminSettingsPage` derives `tab` from `useSearchParams`, so `aria-selected` follows the transition render, while line 46 only waits for the router. Lines 48 and 49 have the same problem.

There is a second, quieter hole at lines 51 and 52. `openTab('Orders')` is followed only by a wait on `search === ''`. If the Orders render has not committed when `router.navigate(-1)` runs, the Tax tab is still on screen from before. The final `waitFor` (lines 55 to 57) then passes without proving that Back brought Tax back.

**Fix**: wait for the rendered tab, then assert the URL. A small helper in the file keeps it readable:

```ts
// React applies a router change in a transition, so the URL is ahead of the screen until it commits.
const tabOpens = (name: string) =>
  waitFor(() =>
    expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true'),
  );

openTab('Tax');
await tabOpens('Tax');
expect(router.state.location.search).toBe('?tab=tax');
expect(panelOf('Tax')).toHaveAttribute('data-state', 'active');
expect(panelOf('Orders')).toHaveAttribute('data-state', 'inactive');

openTab('Orders');
await tabOpens('Orders');
expect(router.state.location.search).toBe('');

await router.navigate(-1);
await tabOpens('Tax');
```

**Status**: fixed

## 3. `admin-settings-tabs.test.tsx` > "replaces the history entry on arrow keys, and pushes one on a click" (timed out at 5000 ms)

**Failing line**: `apps/web/test/routes/admin-settings-tabs.test.tsx:166`. The cause is at lines 159 and 162.

```ts
fireEvent.keyDown(orders, { key: 'ArrowRight' });
await waitFor(() => expect(router.state.location.search).toBe('?tab=tax'));          // 159
expect(router.state.historyAction).toBe('REPLACE');
fireEvent.keyDown(screen.getByRole('tab', { name: 'Tax' }), { key: 'ArrowRight' });
await waitFor(() => expect(router.state.historyAction).toBe('REPLACE'));              // 162
expect(router.state.location.search).toBe('?tab=refunds');
openTab('Orders');
await waitFor(() => expect(router.state.historyAction).toBe('PUSH'));                 // 166
```

**Root cause**: this is the same race, and here it loses the click for good, so it is not starvation. The timeout is only how the failure shows up. The sequence is:

- Line 162 waits for nothing. `historyAction` is already `REPLACE` from the first arrow, so it passes on the first check. Radix's roving focus moves focus in a `setTimeout`, which runs during the `setTimeout(0)` that Testing Library's `asyncWrapper` awaits. The navigation to `?tab=refunds` then completes in microtasks, so line 163 passes on the router.
- By then neither tab transition (Tax, then Refunds) has necessarily committed, and the Tabs still render `value="orders"`. `openTab('Orders')` fires `mousedown`. Radix's `TabsTrigger` first calls `focus()`, and its `onFocus` skips activation because Orders `isSelected`. It then calls `onValueChange('orders')`. Radix's `useControllableState` drops a change equal to the current controlled `prop` (`if (value2 !== prop)`), and `prop` is still the stale `'orders'`. So `changeTab` never runs, nothing is pushed, and the `waitFor` at line 166 can never pass.
- Vitest's 5 s test timer started earlier than Testing Library's 5 s `waitFor` timer, so it fires first and reports "timed out". With `--testTimeout=30000` the same failure shows as "expected 'REPLACE' to be 'PUSH'" after 5 s.
- Raising the timeout cannot fix this.

**Fix**: wait for each tab to render as open before the next key or press, and assert the router after it:

```ts
fireEvent.keyDown(orders, { key: 'ArrowRight' });
await tabOpens('Tax');
expect(router.state.location.search).toBe('?tab=tax');
expect(router.state.historyAction).toBe('REPLACE');
fireEvent.keyDown(screen.getByRole('tab', { name: 'Tax' }), { key: 'ArrowRight' });
await tabOpens('Refunds');
expect(router.state.location.search).toBe('?tab=refunds');
expect(router.state.historyAction).toBe('REPLACE');

openTab('Orders');
await waitFor(() => expect(router.state.historyAction).toBe('PUSH'));
```

**Status**: fixed

### Same cause, not flaky but hollow: "opens the first tab that has an error when saving fails, and marks it" (lines 128 to 131)

`openTab('Email')` is followed at once by `openTab('Orders')`, with no wait in between. The Email render has not committed, so the press on Orders is dropped exactly as above. A probe ran 3 times out of 3 and found Orders still `aria-selected="true"` at the press, with the URL left at `?tab=email`. The test passes, but it never saves from another tab, which is the case its name describes. The fix is `await tabOpens('Email')` after the first `openTab` and `await tabOpens('Orders')` after the second.

## 4. The web project's test timeout is lower than one wait (CPU starvation)

**Where**: `apps/web/vitest.config.mts` sets no `testTimeout`, so Vitest's 5000 ms applies. `apps/web/test/setup.ts:7` sets `asyncUtilTimeout: 5000` on purpose, because the first visit to a lazy admin route transforms its chunk on demand. The test budget equals the budget of a single wait, so a test cannot use the wait budget that setup grants it.

**Evidence**: with every assertion passing (`--testTimeout=30000`), these tests ran over 5 s under load: the orders journey (7.8 s), product create (7.0 s), and the first test of `admin-lists`, which is the cold lazy chunk (5.4 s). The first tests of other files came close: `toast-errors` (5.0 s), admin order detail (4.6 s), the dashboard (4.3 s). With the default timeout, the orders journey and product create both failed as "Test timed out in 5000ms" in 2 runs out of 2.

**Fix**: set `testTimeout: 15_000` in the `test` block of `apps/web/vitest.config.mts`. This is a timeout raise, and it is justified for these reasons:
- The tests are legitimately long or pay a one-off chunk transform.
- They pass with no race once the timer is out of the way.
- The overall budget must exceed one `waitFor` budget, or the 5 s in `setup.ts` cannot be used.
- The backend projects already use 30 s.

A per-test `{ timeout: 15_000 }` on the two journeys would not cover the first-visit tests, which also reach 5.4 s. This change does not fix sections 1 to 3. Without those fixes, section 3 would still fail, just after 5 s of `waitFor` instead of 5 s of test time.

**Status**: fixed

## Not an app bug

The app shows what the URL says. A real person's press is not dropped, because a browser commits a tab or filter change in milliseconds, long before a second press can land. In the tests, the press lands in the same tick as the navigation. Do not use `flushSync` in the router or a `useTransitions={false}` on `RouterProvider` to make tests pass. The tests should wait for what they assert.

## Fix plan, in order

1. `admin-lists.test.tsx:186-187`: wait for the Status combobox to read "Any status", then assert the URL.
2. `admin-settings-tabs.test.tsx`: add `tabOpens(name)`. In "keeps the open tab in the URL", replace the router waits at lines 46 and 52 with `tabOpens('Tax')` and `tabOpens('Orders')` followed by the URL assertions, and use `tabOpens('Tax')` after Back. In "replaces the history entry", replace the waits at lines 159 and 162 with `tabOpens('Tax')` and `tabOpens('Refunds')`. In "opens the first tab that has an error", wait for Email and then Orders after each `openTab`.
3. `apps/web/vitest.config.mts`: `testTimeout: 15_000`, for the reasons in section 4.
4. Rule for new tests, worth a line in `apps/web/AGENTS.md` Gotchas: `router.state` runs ahead of the DOM, because `RouterProvider` renders in a transition. Wait on what the screen shows (`aria-selected`, a control's text, an enabled button) before asserting the DOM or pressing a control whose behavior depends on the rendered value. Assert `router.state` afterwards.
