import { useMutation, useQueryClient } from '@tanstack/react-query';
import { auditKeys } from '@/entities/audit';
import { adminTicketResponseSchema, ticketKeys } from '@/entities/ticket';
import { apiRequest } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { ticketActionErrorMessage } from '../model/messages';

export type TicketAction = 'close' | 'reopen';

const SUCCESS: Record<TicketAction, string> = {
  close: 'Ticket closed',
  reopen: 'Ticket reopened',
};

/** Closes or reopens one ticket; the answer is the ticket after the change, so the page shows it at once. */
export function useTicketAction(ticketId: string, action: TicketAction) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest(`/admin/tickets/${ticketId}/${action}`, {
        method: 'POST',
        body: {},
        parse: (data) => adminTicketResponseSchema.parse(data),
      }),
    onSuccess: (answer) => {
      queryClient.setQueryData(ticketKeys.detail(ticketId), answer);
      toast.success(SUCCESS[action]);
    },
    onError: (error) => toast.error(ticketActionErrorMessage(error)),
    onSettled: () => {
      // Also after a refusal: the ticket may have changed under the admin, so show it as it is.
      void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
    },
  });
}
