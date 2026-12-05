import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OptionSelect } from './option-select';

const OPTIONS = [
  { value: 'furniture', label: 'Furniture' },
  { value: 'electronics', label: 'Electronics' },
];

function Harness({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="category">Category</label>
      <OptionSelect
        id="category"
        value={value}
        emptyLabel="Any category"
        options={OPTIONS}
        onChange={setValue}
      />
      <output>{`value:${value}`}</output>
    </>
  );
}

const open = () =>
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Category' }), { key: 'ArrowDown' });

describe('OptionSelect', () => {
  it('shows the empty row as the choice while nothing is picked', () => {
    render(<Harness />);
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent('Any category');
  });

  it('picks an option and gives back its value', async () => {
    render(<Harness />);
    open();
    fireEvent.click(await screen.findByRole('option', { name: 'Electronics' }));
    expect(screen.getByText('value:electronics')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveTextContent('Electronics');
  });

  it('gives an empty string back when the empty row is picked again', async () => {
    render(<Harness initial="furniture" />);
    open();
    fireEvent.click(await screen.findByRole('option', { name: 'Any category' }));
    expect(screen.getByText('value:')).toBeInTheDocument();
  });

  it('opens and picks with the keyboard alone', async () => {
    render(<Harness />);
    open();
    await screen.findByRole('listbox');
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' });
    await waitFor(() => expect(document.activeElement).toHaveTextContent('Furniture'));
    fireEvent.keyDown(document.activeElement as Element, { key: 'Enter' });
    expect(screen.getByText('value:furniture')).toBeInTheDocument();
  });
});
