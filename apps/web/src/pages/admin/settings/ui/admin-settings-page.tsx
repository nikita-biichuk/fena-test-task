import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { AdminPageHeader } from '@/widgets/admin-layout';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { settingsQueries } from '../api/settings-queries';
import { DEFAULT_TAB, type SettingTabId } from '../config/setting-tabs';
import { tabFromParam, type TabChange } from '../model/setting-tabs';
import { SettingsForm } from './settings-form';
import { SettingsSkeleton } from './settings-skeleton';

/** `/admin/settings`: numbers checked against the shared schemas and saved all or nothing, by topic. */
export function AdminSettingsPage() {
  const settings = useQuery(settingsQueries.get());
  const [params, setParams] = useSearchParams();
  const tab = tabFromParam(params.get('tab'));

  function changeTab(next: SettingTabId, { replace }: TabChange) {
    setParams(next === DEFAULT_TAB ? {} : { tab: next }, { replace });
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Settings"
        description="Change how the shop behaves without a deploy. Each setting says when a change takes effect."
      />
      {settings.isPending ? <SettingsSkeleton /> : null}
      {settings.isError ? (
        <LoadErrorAlert
          text="We could not load the settings."
          error={settings.error}
          onRetry={settings.refetch}
        />
      ) : null}
      {/* Keyed by what was stored last, so after a save the form starts again from the stored values. */}
      {settings.data ? (
        <SettingsForm
          key={settings.data.entries.map((entry) => entry.updatedAt ?? '-').join('|')}
          saved={settings.data}
          tab={tab}
          onTabChange={changeTab}
        />
      ) : null}
    </div>
  );
}
