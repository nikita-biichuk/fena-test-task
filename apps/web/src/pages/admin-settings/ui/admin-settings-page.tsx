import { useState } from 'react';
import {
  CircleCheckIcon,
  Loader2Icon,
  SnowflakeIcon,
  TriangleAlertIcon,
  ZapIcon,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { SETTING_KEYS, SETTING_META, type AdminSettingsResponse } from '@fena-test-task/shared';
import { AdminPageHeader } from '@/widgets/admin-layout';
import { isApiError, serverFieldErrors } from '@/shared/api';
import { formatDateTime } from '@/shared/lib/format-date';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { useSaveSettings } from '../api/save-settings-mutation';
import { settingsQueries } from '../api/settings-queries';
import {
  SETTING_FIELDS,
  draftOf,
  readDraft,
  settingOf,
  type SettingField,
  type SettingsDraft,
} from '../lib/settings-form';
import { SettingsField } from './settings-field';

const FIELD_LABELS: Record<SettingField, string> = {
  orderExpiryMinutes: 'Minutes to pay',
  'vatRates.GB': 'United Kingdom VAT',
  'vatRates.IE': 'Ireland VAT',
  refundWindowDays: 'Days after payment',
  maxQuantityPerLine: 'Units per line',
  emailFailureRate: 'Failure rate',
};

const FIELD_UNITS: Record<SettingField, string> = {
  orderExpiryMinutes: 'minutes',
  'vatRates.GB': '%',
  'vatRates.IE': '%',
  refundWindowDays: 'days',
  maxQuantityPerLine: 'units',
  emailFailureRate: '0 to 1',
};

const GROUPS = [
  {
    applies: 'frozen',
    icon: SnowflakeIcon,
    title: 'Copied onto each order',
    note: 'Applies to new orders only. An order keeps the expiry time and VAT rate it was placed with, so a receipt and a refund always match what was charged.',
    keys: SETTING_KEYS.filter((key) => SETTING_META[key].applies === 'frozen'),
  },
  {
    applies: 'live',
    icon: ZapIcon,
    title: 'Applies right away',
    note: 'Read every time it is needed, so the change takes effect within seconds on every server, with no restart.',
    keys: SETTING_KEYS.filter((key) => SETTING_META[key].applies === 'live'),
  },
] as const;

/**
 * `/admin/settings`: every business rule an admin can change. Numbers are checked against their
 * bounds (the same shared schemas the server uses) and saved together, all or nothing. Each change
 * is audited with its before and after values.
 */
export function AdminSettingsPage() {
  const settings = useQuery(settingsQueries.get());

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Settings"
        description="Change how the shop behaves without a deploy. Each setting says when a change takes effect."
      />
      {settings.isPending ? (
        <div aria-busy="true" aria-label="Loading settings" className="flex flex-col gap-4">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      ) : null}
      {settings.isError ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            We could not load the settings.
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void settings.refetch()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {/* Keyed by what was stored last, so after a save the form starts again from the stored values. */}
      {settings.data ? (
        <SettingsForm
          key={settings.data.entries.map((entry) => entry.updatedAt ?? '-').join('|')}
          saved={settings.data}
        />
      ) : null}
    </div>
  );
}

function SettingsForm({ saved }: { saved: AdminSettingsResponse }) {
  const [draft, setDraft] = useState<SettingsDraft>(() => draftOf(saved.settings));
  const [clientErrors, setClientErrors] = useState<Partial<Record<SettingField, string>>>({});
  const save = useSaveSettings();
  const serverErrors = serverFieldErrors(save.error);
  const errors = { ...serverErrors, ...clientErrors } as Partial<Record<SettingField, string>>;
  const lastChange = new Map(saved.entries.map((entry) => [entry.key, entry]));

  const read = readDraft(draft, saved.settings);
  const dirty = !read.ok || Object.keys(read.changes).length > 0;

  function edit(field: SettingField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setClientErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
    if (save.isError || save.isSuccess) save.reset();
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const result = readDraft(draft, saved.settings);
    if (!result.ok) {
      setClientErrors(result.errors);
      return;
    }
    setClientErrors({});
    if (Object.keys(result.changes).length > 0) save.mutate(result.changes);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <div aria-live="polite" className="empty:hidden">
        {save.isSuccess ? (
          <Alert>
            <CircleCheckIcon aria-hidden="true" />
            <AlertDescription>
              Saved. The changes are in the audit log with their before and after values.
            </AlertDescription>
          </Alert>
        ) : null}
        {save.isError && Object.keys(serverErrors).length === 0 ? (
          <Alert variant="destructive" role="alert">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertDescription>
              {isApiError(save.error) && (save.error.status === 401 || save.error.status === 403)
                ? 'Your admin session ended. Log in again.'
                : 'The settings could not be saved. Nothing was changed. Try again in a moment.'}
            </AlertDescription>
          </Alert>
        ) : null}
        {Object.keys(errors).length > 0 ? (
          <Alert variant="destructive" role="alert">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertDescription>
              Some values are outside their bounds. Fix the fields marked below, then save again.
              Nothing was changed.
            </AlertDescription>
          </Alert>
        ) : null}
      </div>

      {GROUPS.map((group) => (
        <Card key={group.applies}>
          <CardHeader>
            <CardTitle role="heading" aria-level={2} className="flex flex-wrap items-center gap-2">
              <group.icon className="size-4" aria-hidden="true" />
              {group.title}
            </CardTitle>
            <CardDescription>{group.note}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-8">
            {group.keys.map((key) => {
              const meta = SETTING_META[key];
              const fields = SETTING_FIELDS.filter((field) => settingOf(field) === key);
              const changed = lastChange.get(key);
              return (
                <fieldset
                  key={key}
                  className="flex flex-col gap-3 border-t pt-5 first:border-t-0 first:pt-0"
                >
                  <legend className="sr-only">{meta.label}</legend>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-medium">{meta.label}</h3>
                    <Badge variant={meta.applies === 'frozen' ? 'secondary' : 'outline'}>
                      {meta.applies === 'frozen' ? 'New orders only' : 'Applies right away'}
                    </Badge>
                  </div>
                  <p className="max-w-prose text-sm text-muted-foreground">{meta.description}</p>
                  <div className="flex flex-wrap gap-x-6 gap-y-4">
                    {fields.map((field) => (
                      <SettingsField
                        key={field}
                        field={field}
                        label={FIELD_LABELS[field]}
                        unit={FIELD_UNITS[field]}
                        help={fields.length > 1 ? 'The rate for this country.' : ''}
                        value={draft[field]}
                        error={errors[field]}
                        onChange={(value) => edit(field, value)}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {changed?.updatedAt && changed.updatedBy
                      ? `Last changed ${formatDateTime(changed.updatedAt)}.`
                      : 'Never changed: this is the default.'}
                  </p>
                </fieldset>
              );
            })}
          </CardContent>
        </Card>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!dirty || save.isPending}>
          {save.isPending ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
          Save changes
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!dirty || save.isPending}
          onClick={() => {
            setDraft(draftOf(saved.settings));
            setClientErrors({});
            save.reset();
          }}
        >
          Discard changes
        </Button>
        {!dirty ? <p className="text-sm text-muted-foreground">Nothing to save.</p> : null}
      </div>
    </form>
  );
}
