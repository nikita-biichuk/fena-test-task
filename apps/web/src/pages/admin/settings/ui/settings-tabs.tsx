import type { AdminSettingsResponse } from '@fena-test-task/shared';
import { cn } from '@/shared/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { SETTING_TABS, type SettingTabId } from '../config/setting-tabs';
import { tabFromParam } from '../model/setting-tabs';
import type { SettingField, SettingsDraft } from '../model/settings-form';
import { SettingTabPanel } from './setting-tab-panel';

interface SettingsTabsProps {
  tab: SettingTabId;
  onTabChange: (tab: SettingTabId) => void;
  draft: SettingsDraft;
  errors: Partial<Record<SettingField, string>>;
  changedTabs: readonly SettingTabId[];
  failingTabs: readonly SettingTabId[];
  lastChange: Map<string, AdminSettingsResponse['entries'][number]>;
  onEdit: (field: SettingField, value: string) => void;
}

type TabStatus = 'has errors' | 'unsaved changes' | null;

function statusOf(failing: boolean, changed: boolean): TabStatus {
  if (failing) return 'has errors';
  return changed ? 'unsaved changes' : null;
}

/** One tab a topic; every panel stays mounted, so a field in a closed tab keeps its value and error. */
export function SettingsTabs({
  tab,
  onTabChange,
  changedTabs,
  failingTabs,
  ...panel
}: SettingsTabsProps) {
  return (
    <Tabs value={tab} onValueChange={(value) => onTabChange(tabFromParam(value))}>
      <TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit">
        {SETTING_TABS.map((entry) => {
          const status = statusOf(failingTabs.includes(entry.id), changedTabs.includes(entry.id));
          return (
            <TabsTrigger
              key={entry.id}
              value={entry.id}
              aria-label={status ? `${entry.label} (${status})` : undefined}
              className="h-8 flex-none px-3"
            >
              <entry.icon aria-hidden="true" />
              {entry.label}
              {status ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-2 rounded-full',
                    status === 'has errors' ? 'bg-destructive' : 'bg-primary',
                  )}
                />
              ) : null}
            </TabsTrigger>
          );
        })}
      </TabsList>
      {SETTING_TABS.map((entry) => (
        <TabsContent
          key={entry.id}
          value={entry.id}
          forceMount
          className="data-[state=inactive]:hidden"
        >
          <SettingTabPanel tab={entry} {...panel} />
        </TabsContent>
      ))}
    </Tabs>
  );
}
