import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatePicker } from './date-picker';

function Harness({ initial }: { initial: string }) {
  const [value, setValue] = useState<string | undefined>(initial);
  return (
    <>
      <label htmlFor="day">Created from</label>
      <DatePicker id="day" value={value} onChange={setValue} />
      <output>{`value:${value ?? 'none'}`}</output>
    </>
  );
}

const dayCell = (iso: string) => document.querySelector(`[data-day="${iso}"]:not([data-outside])`);

// A day built from `new Date('YYYY-MM-DD')` is UTC midnight, so west of UTC it lands on the day
// before: these zones are where that would show.
const ZONES = [
  ['America/Los_Angeles', 'UTC-8, and a daylight saving change on 8 March'],
  ['Pacific/Kiritimati', 'UTC+14, the furthest ahead'],
  ['Pacific/Pago_Pago', 'UTC-11, the furthest behind'],
] as const;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each(ZONES)('the day of a date picker in %s (%s)', (name) => {
  beforeEach(() => {
    vi.stubEnv('TZ', name);
  });

  it('runs in that zone', () => {
    const offset = new Date(2026, 11, 1).getTimezoneOffset();
    expect(offset).toBe(
      name === 'Pacific/Kiritimati' ? -840 : name === 'Pacific/Pago_Pago' ? 660 : 480,
    );
  });

  it.each(['2026-12-01', '2026-12-31', '2026-03-08', '2026-11-01'])(
    'shows %s as that same day and writes the same text back',
    (iso) => {
      const { unmount } = render(<Harness initial={iso} />);
      const shown = new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(`${iso}T00:00:00Z`));
      expect(screen.getByRole('button', { name: 'Created from' })).toHaveTextContent(shown);
      fireEvent.click(screen.getByRole('button', { name: 'Created from' }));
      expect(dayCell(iso)).toHaveAttribute('data-selected', 'true');
      unmount();
    },
  );

  it('picks the first and the last day of a month as their own text', () => {
    render(<Harness initial="2026-12-15" />);
    fireEvent.click(screen.getByRole('button', { name: 'Created from' }));
    fireEvent.click(within(dayCell('2026-12-31') as HTMLElement).getByRole('button'));
    expect(screen.getByText('value:2026-12-31')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Created from' }));
    fireEvent.click(within(dayCell('2026-12-01') as HTMLElement).getByRole('button'));
    expect(screen.getByText('value:2026-12-01')).toBeInTheDocument();
  });
});
