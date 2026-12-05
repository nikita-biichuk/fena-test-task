import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { AdminPageHeader } from '@/widgets/admin-layout';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { Skeleton } from '@/shared/ui/skeleton';
import { settingsQueries } from '../api/settings-queries';
import { DEFAULT_TAB, type SettingTabId } from '../config/setting-tabs';
import { tabFromParam } from '../model/setting-tabs';
import { SettingsForm } from './settings-form';

/** `/admin/settings`: numbers checked against the shared schemas and saved all or nothing, by topic. */
export function AdminSettingsPage() {
  const settings = useQuery(settingsQueries.get());
  const [params, setParams] = useSearchParams();
  const tab = tabFromParam(params.get('tab'));

  function changeTab(next: SettingTabId) {
    setParams(next === DEFAULT_TAB ? {} : { tab: next });
  }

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
