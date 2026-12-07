import { DEFAULT_TIME_ZONE, isKnownTimeZone } from '@fena-test-task/shared';

/** The IANA zone every time on screen is shown in, which the admin day filters must read their days in. */
export function browserTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // A name the server would refuse (no area, such as `CET`) reads as UTC rather than failing every filter.
    return isKnownTimeZone(zone) ? zone : DEFAULT_TIME_ZONE;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/** A moment as `YYYY-MM-DD` in the browser's own zone, the day the admin sees it on. */
export function localDay(at: number | Date): string {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
