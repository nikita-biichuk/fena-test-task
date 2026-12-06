import {
  SETTING_FIELDS,
  TEXT_FIELD,
  settingOf,
  type SettingField,
  type SettingsDraft,
} from './settings-form';
import { DEFAULT_TAB, SETTING_TABS, type SettingTabId } from '../config/setting-tabs';

/** How a tab change enters the history: a keyboard walk along the tabs replaces the entry. */
export interface TabChange {
  replace: boolean;
}

/** The tab named in the URL, else the first one. */
export function tabFromParam(value: string | null): SettingTabId {
  return SETTING_TABS.find((tab) => tab.id === value)?.id ?? DEFAULT_TAB;
}

/** The tab that holds a field. */
export function tabOfField(field: SettingField): SettingTabId {
  const key = settingOf(field);
  return (
    SETTING_TABS.find((tab) => (tab.keys as readonly string[]).includes(key)) ?? SETTING_TABS[0]
  ).id;
}

/** A blank or non numeric entry counts as a change, since it is not the stored number; text is compared trimmed. */
function fieldChanged(field: SettingField, entered: string, stored: string): boolean {
  const text = entered.trim();
  if (field === TEXT_FIELD) return text !== stored;
  const value = text === '' ? Number.NaN : Number(text);
  return Number.isNaN(value) || value !== Number(stored);
}

/** The tabs that hold at least one field that differs from what is stored, in tab order. */
export function tabsWithChanges(draft: SettingsDraft, stored: SettingsDraft): SettingTabId[] {
  const changed = new Set(
    SETTING_FIELDS.filter((field) => fieldChanged(field, draft[field], stored[field])).map(
      tabOfField,
    ),
  );
  return SETTING_TABS.map((tab) => tab.id).filter((id) => changed.has(id));
}

/** The tabs that hold a field with an error, in tab order. */
export function tabsWithErrors(errors: Partial<Record<string, string>>): SettingTabId[] {
  const failing = new Set(
    SETTING_FIELDS.filter((field) => errors[field] !== undefined).map(tabOfField),
  );
  return SETTING_TABS.map((tab) => tab.id).filter((id) => failing.has(id));
}
