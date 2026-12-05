import { useRef } from 'react';
import type { AdminSettingsResponse } from '@fena-test-task/shared';
import { cn } from '@/shared/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { SETTING_TABS, type SettingTabId } from '../config/setting-tabs';
import { tabFromParam, type TabChange } from '../model/setting-tabs';
import type { SettingField, SettingsDraft } from '../model/settings-form';
import { SettingTabPanel } from './setting-tab-panel';

interface SettingsTabsProps {
  tab: SettingTabId;
  onTabChange: (tab: SettingTabId, change: TabChange) => void;
  draft: SettingsDraft;
  errors: Partial<Record<SettingField, string>>;
  changedTabs: readonly SettingTabId[];
  failingTabs: readonly SettingTabId[];
  lastChange: Map<string, AdminSettingsResponse['entries'][number]>;
  onEdit: (field: SettingField, value: string) => void;
}

const ARROW_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);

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
  // Arrow keys activate each tab they pass, so Back would otherwise step through all of them.
  const byKeyboard = useRef(false);

  function change(value: string) {
    onTabChange(tabFromParam(value), { replace: byKeyboard.current });
    byKeyboard.current = false;
  }

  return (
    <Tabs value={tab} onValueChange={change}>
      <TabsList
        className="h-auto w-full flex-wrap justify-start sm:w-fit"
        onKeyDown={(event) => {
          byKeyboard.current = ARROW_KEYS.has(event.key);
        }}
        onPointerDown={() => {
          byKeyboard.current = false;
        }}
      >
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
                    status === 'has errors' ? 'bg-destructive' : 'bg-primary dark:bg-foreground',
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
