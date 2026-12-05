## Part 1. Verify fixes

- **D-1**: Money in emails uses `formatMoney` (`£34.80`) and the sample data and e2e check follow: the spec names `formatMoney` and the `Discount: £34.80 (coupon WELCOME10)` shape.
- **D-2**: `formatMinorAmount` removed from `@fena-test-task/shared`: nothing uses it any more, and an unused public helper invites the old wording back.
- **D-3**: The new migration `0009_emails_show_currency.sql` matches subject and body of `order_confirmation` against the 0005 default; the refund and other templates need no rewrite because their default text is unchanged and only the `amount` value now carries the sign.
- **D-4**: Migration test `email-template-upgrade.int.test.ts` keeps the 0005 cases but expects the 0005 output as a literal, since the shared default has moved on; the 0009 cases follow the same pattern.
- **D-5**: The preview is classed as a read by a `@CountAsRead()` route decorator in `infrastructure/security`: a decorator keeps the rule next to the route and leaves the guard's method rule intact.
- **D-6**: HydrateFallback is a small `RouteFallback` (skeleton and a screen reader "Loading") set as `HydrateFallback` on the two top level routes that hold the session loader: a router option would hide the warning without showing anything while the session check runs.
- **D-7**: The HydrateFallback web test lives in its own file because React Router warns once per module instance, so a shared test file would hide the warning.
- **D-8**: `apps/web/vitest.config.mts` sets `VITE_API_URL=/api` for tests: the earlier change to an absolute default URL made every `mockApi` test fail (it strips `/api`), and this keeps the tests and their `/api/admin/queues/` expectations as they are.
- **D-9**: `ignoredBuiltDependencies` lists `cpu-features`, `msgpackr-extract`, `protobufjs` and `ssh2`, the four packages a fresh clone reported (found by installing a clone): all only build optional native speed ups or a version notice, so none is run.
