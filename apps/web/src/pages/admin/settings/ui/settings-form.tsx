import { useState } from 'react';
import { CircleCheckIcon } from 'lucide-react';
import type { AdminSettingsResponse } from '@fena-test-task/shared';
import { ADMIN_SESSION_ENDED_MESSAGE, isApiError, serverFieldErrors } from '@/shared/api';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Spinner } from '@/shared/ui/spinner';
import type { SettingTabId } from '../config/setting-tabs';
import { useSaveSettings } from '../api/save-settings-mutation';
import { tabsWithChanges, tabsWithErrors } from '../model/setting-tabs';
import { draftOf, readDraft, type SettingField, type SettingsDraft } from '../model/settings-form';
import { SettingsTabs } from './settings-tabs';

interface SettingsFormProps {
  saved: AdminSettingsResponse;
  tab: SettingTabId;
  onTabChange: (tab: SettingTabId) => void;
}

export function SettingsForm({ saved, tab, onTabChange }: SettingsFormProps) {
  const [draft, setDraft] = useState<SettingsDraft>(() => draftOf(saved.settings));
  const [clientErrors, setClientErrors] = useState<Partial<Record<SettingField, string>>>({});
  const save = useSaveSettings();
  const serverErrors = serverFieldErrors(save.error);
  const errors = { ...serverErrors, ...clientErrors } as Partial<Record<SettingField, string>>;
  const lastChange = new Map(saved.entries.map((entry) => [entry.key, entry]));

  const read = readDraft(draft, saved.settings);
  const dirty = !read.ok || Object.keys(read.changes).length > 0;
  const changedTabs = tabsWithChanges(draft, draftOf(saved.settings));
  const failingTabs = tabsWithErrors(errors);

  // A field error in a closed tab would be easy to miss, so the first such tab opens.
  function showFirstError(fields: Partial<Record<string, string>>) {
    const [first] = tabsWithErrors(fields);
    if (first) onTabChange(first);
  }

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
      showFirstError(result.errors);
      return;
    }
    setClientErrors({});
    if (Object.keys(result.changes).length > 0) {
      save.mutate(result.changes, { onError: (error) => showFirstError(serverFieldErrors(error)) });
    }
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
          <ErrorAlert>
            {isApiError(save.error) && (save.error.status === 401 || save.error.status === 403)
              ? ADMIN_SESSION_ENDED_MESSAGE
              : 'The settings could not be saved. Nothing was changed. Try again in a moment.'}
          </ErrorAlert>
        ) : null}
        {Object.keys(errors).length > 0 ? (
          <ErrorAlert>
            Some values are outside their bounds. Fix the fields marked below, then save again.
            Nothing was changed.
          </ErrorAlert>
        ) : null}
      </div>

      <SettingsTabs
        tab={tab}
        onTabChange={onTabChange}
        draft={draft}
        errors={errors}
        changedTabs={changedTabs}
        failingTabs={failingTabs}
        lastChange={lastChange}
        onEdit={edit}
      />

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!dirty || save.isPending}>
          {save.isPending ? <Spinner /> : null}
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
        <p className="text-sm text-muted-foreground">
          {dirty ? 'Save applies every change in every tab.' : 'Nothing to save.'}
        </p>
      </div>
    </form>
  );
}
