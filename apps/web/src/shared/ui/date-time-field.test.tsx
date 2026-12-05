import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DateTimeField } from './date-time-field';

function Harness({
  initial = '',
  invalid,
  errorId,
}: {
  initial?: string;
  invalid?: boolean;
  errorId?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="expires">Expires</label>
      <DateTimeField
        id="expires"
        value={value}
        timeLabel="Expiry time"
        invalid={invalid}
        errorId={errorId}
        onChange={setValue}
      />
      <output>{`value:${value}`}</output>
    </>
  );
}

function pickDay(iso: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Expires' }));
  const cell = document.querySelector(`[data-day="${iso}"]:not([data-outside])`);
  fireEvent.click(within(cell as HTMLElement).getByRole('button'));
}

describe('DateTimeField', () => {
  it('keeps the time off until a day is chosen', () => {
    render(<Harness />);
    expect(screen.getByLabelText('Expiry time')).toBeDisabled();
  });

  it('gives a first picked day the time 23:59', () => {
    render(<Harness />);
    expect(screen.getByText('value:')).toBeInTheDocument();
    pickDay('2026-12-04');
    expect(screen.getByText('value:2026-12-04T23:59')).toBeInTheDocument();
    expect(screen.getByLabelText('Expiry time')).toHaveValue('23:59');
  });

  it('keeps the chosen time when another day is picked', () => {
    render(<Harness initial="2026-12-01T10:30" />);
    pickDay('2026-12-04');
    expect(screen.getByText('value:2026-12-04T10:30')).toBeInTheDocument();
  });

  it('takes a typed time on a day that has none yet', () => {
    render(<Harness initial="2026-12-01T" />);
    expect(screen.getByLabelText('Expiry time')).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Expiry time'), { target: { value: '08:15' } });
    expect(screen.getByText('value:2026-12-01T08:15')).toBeInTheDocument();
  });

  it('lets a time be cleared while typing and puts 23:59 back when the field is left', () => {
    render(<Harness initial="2026-12-01T10:30" />);
    const time = screen.getByLabelText('Expiry time');
    fireEvent.change(time, { target: { value: '' } });
    expect(screen.getByText('value:2026-12-01T')).toBeInTheDocument();
    fireEvent.blur(time);
    expect(screen.getByText('value:2026-12-01T23:59')).toBeInTheDocument();
  });

  it('marks both controls invalid and links them to the error', () => {
    render(<Harness initial="2026-12-01T10:30" invalid errorId="expires-error" />);
    for (const control of [
      screen.getByRole('button', { name: 'Expires' }),
      screen.getByLabelText('Expiry time'),
    ]) {
      expect(control).toHaveAttribute('aria-invalid', 'true');
      expect(control.getAttribute('aria-describedby')).toContain('expires-error');
    }
  });

  it('is valid by default', () => {
    render(<Harness initial="2026-12-01T10:30" />);
    expect(screen.getByRole('button', { name: 'Expires' })).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('Expiry time')).not.toHaveAttribute('aria-describedby');
  });
});
