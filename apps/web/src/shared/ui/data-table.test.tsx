import { render, screen, within } from '@testing-library/react';
import { createColumnHelper } from '@tanstack/react-table';
import { describe, expect, it } from 'vitest';
import { DataTable } from './data-table';

interface Row {
  id: string;
  name: string;
}

const column = createColumnHelper<Row>();
const columns = [
  column.accessor('name', { header: 'Name' }),
  column.display({ id: 'actions', header: 'Actions', cell: () => <button>Go</button> }),
];
const rows: Row[] = [{ id: 'a', name: 'Ada' }];

describe('DataTable on a phone', () => {
  it('stacks into cards when asked: each value carries its column title and the table roles are explicit', () => {
    render(<DataTable label="Things" columns={columns} data={rows} stackOnPhone />);
    const table = screen.getByRole('table', { name: 'Things' });
    const cells = within(table).getAllByRole('cell');
    expect(cells).toHaveLength(2);
    expect(within(cells[0] as HTMLElement).getByText('Name')).toHaveClass('sm:hidden');
    expect(within(cells[1] as HTMLElement).getByText('Actions')).toHaveClass('sm:hidden');
    expect(within(cells[1] as HTMLElement).getByRole('button', { name: 'Go' })).toBeInTheDocument();
  });

  it('keeps a plain table, with no extra titles, when not asked', () => {
    render(<DataTable label="Things" columns={columns} data={rows} />);
    const table = screen.getByRole('table', { name: 'Things' });
    expect(within(table).getAllByText('Name')).toHaveLength(1);
  });
});
