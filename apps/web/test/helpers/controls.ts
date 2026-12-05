import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';

/** The cell of a day of the open calendar, left out when it only shows from the next month. */
export const dayCell = (iso: string) =>
  document.querySelector(`[data-day="${iso}"]:not([data-outside])`);

/** The button inside the cell of a day of the open calendar. */
export function dayButton(iso: string): HTMLElement {
  const cell = dayCell(iso);
  if (!cell) throw new Error(`${iso} is not shown in the open calendar`);
  return within(cell as HTMLElement).getByRole('button');
}

/** Opens a shadcn Select by its label and picks an option by its name, like a person would. */
export async function chooseOption(
  label: string | RegExp,
  option: string | RegExp,
  scope: HTMLElement = document.body,
) {
  fireEvent.keyDown(within(scope).getByRole('combobox', { name: label }), { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: option }));
}

/** Opens a date picker by its label, pages the calendar to the month of `iso` and clicks its day. */
export async function pickDate(label: string, iso: string, scope: HTMLElement = document.body) {
  fireEvent.click(within(scope).getByLabelText(label));
  const calendar = await waitFor(() => {
    const found = document.body.querySelector<HTMLElement>('[data-slot="calendar"]');
    if (!found) throw new Error('The calendar is not open');
    return found;
  });
  const target = new Date(`${iso.slice(0, 7)}-01T00:00:00`);
  for (let step = 0; step < 60; step++) {
    if (dayCell(iso)) {
      fireEvent.click(dayButton(iso));
      return;
    }
    const shown = new Date(`1 ${within(calendar).getByRole('status').textContent}`);
    fireEvent.click(
      within(calendar).getByRole('button', {
        name: target > shown ? 'Go to the Next Month' : 'Go to the Previous Month',
      }),
    );
  }
  throw new Error(`${iso} is not in reach of the calendar`);
}

/** Today as `YYYY-MM-DD` in the local zone, the day a calendar marks as today. */
export function todayIso(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Opens an AlertDialog by its trigger and checks it asks first: Cancel has focus, confirm is solid destructive. */
export async function openConfirm(
  trigger: HTMLElement,
  title: string | RegExp,
  cancel: string,
  confirm: string,
) {
  fireEvent.click(trigger);
  const dialog = await screen.findByRole('alertdialog', { name: title });
  expect(within(dialog).getByRole('button', { name: cancel })).toHaveFocus();
  expect(within(dialog).getByRole('button', { name: confirm })).toHaveAttribute(
    'data-variant',
    'destructive',
  );
  return dialog;
}

/** Cancels an open AlertDialog and waits for it to go. */
export async function cancelConfirm(dialog: HTMLElement, cancel: string) {
  fireEvent.click(within(dialog).getByRole('button', { name: cancel }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
}

/** Opens a tab by its name, as a mouse press does (Radix tabs act on press, not on click). */
export function openTab(name: string | RegExp) {
  fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0 });
}
