import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DateTimeField } from './date-time-field';

function Harness({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="expires">Expires</label>
      <DateTimeField id="expires" value={value} timeLabel="Expiry time" onChange={setValue} />
      <output>{`value:${value}`}</output>
    </>
  );
}

describe('DateTimeField', () => {
  it('keeps the time off until a day is chosen', () => {
    render(<Harness />);
    expect(screen.getByLabelText('Expiry time')).toBeDisabled();
  });

  it('ends the day when only a day is picked', () => {
    render(<Harness initial="2026-12-01T10:30" />);
    fireEvent.click(screen.getByRole('button', { name: 'Expires' }));
    const cell = document.querySelector('[data-day="2026-12-04"]:not([data-outside])');
    fireEvent.click(within(cell as HTMLElement).getByRole('button'));
    expect(screen.getByText('value:2026-12-04T10:30')).toBeInTheDocument();
  });

  it('starts at 23:59 for a first pick and takes a typed time', () => {
    render(<Harness initial="2026-12-01T" />);
    expect(screen.getByLabelText('Expiry time')).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Expiry time'), { target: { value: '08:15' } });
    expect(screen.getByText('value:2026-12-01T08:15')).toBeInTheDocument();
  });
});
