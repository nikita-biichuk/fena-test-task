# Settings module

`modules/settings/`. Runtime settings an admin can change without a deploy. Table: `settings`.

## The settings (`packages/shared/src/settings/settings.ts`, `settingSchemas`)

| Key | Bounds | Applies |
| --- | --- | --- |
| `orderExpiryMinutes` | 1 to 60 | New orders only (frozen as `expires_at`) |
| `refundWindowDays` | 1 to 365 | Read at each refund request |
| `vatRates` | `{ GB, IE }` percents | New orders only (frozen on the order) |
| `maxQuantityPerLine` | 1 to 999 | At quote and placement |
| `emailFailureRate` | 0 to 1 | Each send (demo of retries) |
| `supportEmail` | Trimmed email, max 254 | Footer and `Reply-To` of every email, the web support links |

## Reading

- Always through `SettingsService` (5 second cache), never straight from the table. Every API and worker copy sees a change within seconds, no restart.
- Read settings before opening a transaction (a reload needs its own pool connection).
- A missing row falls back to its default.

## Writing

`SettingsService.updateMany`, from Admin → Settings (`modules/admin/settings/`): validated by the shared schema, audited with before and after values.

## Public config (`public-config.controller.ts`, `GET /api/config`)

The one public read: the support address and `orderExpiryMinutes`, parsed through `publicConfigSchema`, so a setting is public only when named there. `SettingsHttpModule` is loaded by the API only.

## Adding a setting

1. Add it to `settingSchemas` with bounds, plus a default and a seed value.
2. Decide whether it is frozen on new records or read live, and say so in the admin UI (`pages/admin/settings`, tabs in `config/setting-tabs.ts`).
3. If the web needs it without login, add it to `publicConfigSchema`.
