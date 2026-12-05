import type { AdminSettingsResponse } from '@fena-test-task/shared';
import { SETTING_META } from '@fena-test-task/shared';
import { formatDateTime } from '@/shared/lib/time';
import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { FIELD_LABELS, FIELD_UNITS, type SettingGroup } from '../config/setting-groups';
import {
  SETTING_FIELDS,
  settingOf,
  type SettingField,
  type SettingsDraft,
} from '../model/settings-form';
import { SettingsField } from './settings-field';

interface SettingGroupCardProps {
  group: SettingGroup;
  draft: SettingsDraft;
  errors: Partial<Record<SettingField, string>>;
  /** Who changed each setting last, and when. */
  lastChange: Map<string, AdminSettingsResponse['entries'][number]>;
  onEdit: (field: SettingField, value: string) => void;
}

/** A card of settings that share how a change takes effect. */
export function SettingGroupCard({
  group,
  draft,
  errors,
  lastChange,
  onEdit,
}: SettingGroupCardProps) {
  return (
    <Card>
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
                    onChange={(value) => onEdit(field, value)}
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
  );
}
