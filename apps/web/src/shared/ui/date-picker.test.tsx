import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DatePicker } from './date-picker';

function Harness({ initial, min, max }: { initial?: string; min?: string; max?: string }) {
  const [value, setValue] = useState<string | undefined>(initial);
  return (
    <>
      <label htmlFor="day">Created from</label>
      <DatePicker id="day" value={value} min={min} max={max} onChange={setValue} />
      <output>{`value:${value ?? 'none'}`}</output>
    </>
  );
}

const trigger = () => screen.getByRole('button', { name: 'Created from' });
const caption = () =>
  within(document.querySelector('[data-slot="calendar"]') as HTMLElement).getByRole('status');
const dayCell = (iso: string) => document.querySelector(`[data-day="${iso}"]:not([data-outside])`);

describe('DatePicker', () => {
  it('shows the placeholder, then the chosen day written out', () => {
    const { unmount } = render(<Harness />);
    expect(trigger()).toHaveTextContent('Pick a date');
    unmount();
    render(<Harness initial="2026-12-01" />);
    expect(trigger()).toHaveTextContent('1 Dec 2026');
  });

  it('writes the day as YYYY-MM-DD and closes', () => {
    render(<Harness initial="2026-12-01" />);
    fireEvent.click(trigger());
    fireEvent.click(within(dayCell('2026-12-04') as HTMLElement).getByRole('button'));
    expect(screen.getByText('value:2026-12-04')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the day of a first or last day of the month', () => {
    render(<Harness initial="2026-12-31" />);
    expect(trigger()).toHaveTextContent('31 Dec 2026');
    fireEvent.click(trigger());
    expect(dayCell('2026-12-31')).toHaveAttribute('data-selected', 'true');
  });

  it('cannot pick a day outside the other end of the range', () => {
    render(<Harness initial="2026-12-10" min="2026-12-08" max="2026-12-12" />);
    fireEvent.click(trigger());
    expect(within(dayCell('2026-12-07') as HTMLElement).getByRole('button')).toBeDisabled();
    expect(within(dayCell('2026-12-13') as HTMLElement).getByRole('button')).toBeDisabled();
    expect(within(dayCell('2026-12-11') as HTMLElement).getByRole('button')).toBeEnabled();
  });

  it('keeps the day when the chosen day is clicked again, only the button clears it', () => {
    render(<Harness initial="2026-12-01" />);
    fireEvent.click(trigger());
    fireEvent.click(within(dayCell('2026-12-01') as HTMLElement).getByRole('button'));
    expect(screen.getByText('value:2026-12-01')).toBeInTheDocument();
  });

  it('opens with the chosen day focused, not the previous month button', async () => {
    render(<Harness initial="2026-12-10" />);
    fireEvent.click(trigger());
    const chosen = within(dayCell('2026-12-10') as HTMLElement).getByRole('button');
    await waitFor(() => expect(chosen).toHaveFocus());
  });

  it('marks the trigger invalid and links the error after the chosen day', () => {
    render(<DatePicker id="d" value="2026-12-01" onChange={() => {}} invalid describedBy="err" />);
    const button = document.getElementById('d') as HTMLElement;
    expect(button).toHaveAttribute('aria-invalid', 'true');
    expect(button.getAttribute('aria-describedby')).toMatch(/\S+ err$/);
  });

  it('steps a year at a time, so an old day is a few clicks away', () => {
    render(<Harness initial="2026-12-10" />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole('button', { name: 'Previous year' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous year' }));
    expect(caption()).toHaveTextContent('December 2024');
    fireEvent.click(within(dayCell('2024-12-03') as HTMLElement).getByRole('button'));
    expect(screen.getByText('value:2024-12-03')).toBeInTheDocument();
    fireEvent.click(trigger());
    expect(caption()).toHaveTextContent('December 2024');
    fireEvent.click(screen.getByRole('button', { name: 'Next year' }));
    expect(caption()).toHaveTextContent('December 2025');
  });

  it('clears the day with a button, reachable by keyboard', () => {
    render(<Harness initial="2026-12-01" />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole('button', { name: 'Clear date' }));
    expect(screen.getByText('value:none')).toBeInTheDocument();
    expect(trigger()).toHaveTextContent('Pick a date');
  });
});
