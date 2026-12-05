import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from './confirm-dialog';

function setup(
  props: { closesOnConfirm?: boolean; confirmDisabled?: boolean; pending?: boolean } = {},
) {
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <ConfirmDialog
      trigger={<Button type="button">Delete it</Button>}
      title="Delete it now?"
      description="This cannot be undone."
      confirmLabel="Delete now"
      cancelLabel="Keep it"
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      {...props}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Delete it' }));
  return { onConfirm, onOpenChange };
}

describe('ConfirmDialog', () => {
  it('opens as an alert dialog with Cancel focused and a solid destructive confirm', async () => {
    setup();
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete it now?' });
    expect(dialog).toHaveAccessibleDescription('This cannot be undone.');
    expect(within(dialog).getByRole('button', { name: 'Keep it' })).toHaveFocus();
    expect(within(dialog).getByRole('button', { name: 'Delete now' })).toHaveAttribute(
      'data-variant',
      'destructive',
    );
  });

  it('closes on Cancel and on Escape without confirming', async () => {
    const { onConfirm } = setup();
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByText('Keep it'));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Delete it' }));
    fireEvent.keyDown(await screen.findByRole('alertdialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('stays open after confirming so the caller can show the result, unless it closes', async () => {
    const { onConfirm } = setup();
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByText('Delete now'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('closes by itself on confirm when asked to', async () => {
    const { onConfirm } = setup({ closesOnConfirm: true });
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByText('Delete now'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('cannot be confirmed while disabled', async () => {
    const { onConfirm } = setup({ confirmDisabled: true });
    const confirm = within(await screen.findByRole('alertdialog')).getByText('Delete now');
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('cannot be closed while its request runs, and the confirm button shows it waits', async () => {
    const { onConfirm, onOpenChange } = setup({ pending: true });
    const dialog = await screen.findByRole('alertdialog');
    const confirm = within(dialog).getByRole('button', { name: 'Delete now' });
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAttribute('aria-busy', 'true');
    expect(confirm.querySelector('svg.animate-spin')).toBeInTheDocument();
    const cancel = within(dialog).getByRole('button', { name: 'Keep it' });
    expect(cancel).toBeDisabled();

    fireEvent.click(cancel);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
