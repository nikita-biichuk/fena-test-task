import type { AdminSettingsResponse } from '@fena-test-task/shared';
import { SETTING_META } from '@fena-test-task/shared';
import { formatDateTime } from '@/shared/lib/time';
import { Badge } from '@/shared/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { APPLIES_NOTES, FIELD_LABELS, FIELD_UNITS, type SettingTab } from '../config/setting-tabs';
import {
  SETTING_FIELDS,
  TEXT_FIELD,
  settingOf,
  type SettingField,
  type SettingsDraft,
} from '../model/settings-form';
import { SettingsField } from './settings-field';
import { SettingsTextField } from './settings-text-field';

interface SettingTabPanelProps {
  tab: SettingTab;
  draft: SettingsDraft;
  errors: Partial<Record<SettingField, string>>;
  lastChange: Map<string, AdminSettingsResponse['entries'][number]>;
  onEdit: (field: SettingField, value: string) => void;
}

interface SettingInputProps {
  field: SettingField;
  help: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}

/** The text field for the support address, the number field for every other setting. */
function SettingInput({ field, help, ...rest }: SettingInputProps) {
  if (field === TEXT_FIELD) {
    return <SettingsTextField field={field} label={FIELD_LABELS[field]} {...rest} />;
  }
  return (
    <SettingsField
      field={field}
      label={FIELD_LABELS[field]}
      unit={FIELD_UNITS[field]}
      help={help}
      {...rest}
    />
  );
}

/** The fields of one settings tab, each with its note on when a change applies. */
export function SettingTabPanel({ tab, draft, errors, lastChange, onEdit }: SettingTabPanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={2} className="flex flex-wrap items-center gap-2">
          <tab.icon className="size-4" aria-hidden="true" />
          {tab.label}
        </CardTitle>
        <CardDescription>{tab.note}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-8">
        {tab.keys.map((key) => {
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
              <p className="max-w-prose text-sm text-muted-foreground">
                {meta.description} {APPLIES_NOTES[meta.applies]}
              </p>
              <div className="flex flex-wrap gap-x-6 gap-y-4">
                {fields.map((field) => (
                  <SettingInput
                    key={field}
                    field={field}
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
