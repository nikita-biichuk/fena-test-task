import { useState } from 'react';
import { pendingOrderIdOf, type AccountProfile } from '@/entities/account';
import { updateAccountErrorMessage, useUpdateAccount } from '@/features/update-account';
import { hasFieldErrors, serverFieldErrors } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { changesOf, draftWith, mergeEdits, nameIssueOf, type SettingsDraft } from './settings-form';

/** The draft, the name error and the save of the settings form. */
export function useProfileForm(profile: AccountProfile) {
  const [edits, setEdits] = useState<Partial<SettingsDraft>>({});
  const [nameError, setNameError] = useState<string | null>(null);
  const save = useUpdateAccount();
  const draft = draftWith(profile, edits);
  const changes = changesOf(draft, profile);
  const dirty = Object.keys(changes).length > 0;
  const serverNameError = serverFieldErrors(save.error)['name'];

  function edit(next: Partial<SettingsDraft>) {
    setEdits((current) => mergeEdits(current, next, profile));
    setNameError(null);
    if (save.isError) save.reset();
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const issue = nameIssueOf(draft);
    if (issue) {
      setNameError(issue);
      return;
    }
    if (!dirty) return;
    save.mutate(changes, {
      onSuccess: () => {
        setEdits({});
        toast.success('Settings saved');
      },
      // A refusal or a bad field is shown in the form; anything else has no form around it.
      onError: (error) => {
        if (pendingOrderIdOf(error) || hasFieldErrors(error)) return;
        toast.error(updateAccountErrorMessage(error));
      },
    });
  }

  return {
    draft,
    dirty,
    edit,
    submit,
    isPending: save.isPending,
    saveError: save.error,
    pendingOrderId: pendingOrderIdOf(save.error),
    nameError: nameError ?? serverNameError ?? null,
  };
}
