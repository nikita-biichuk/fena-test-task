import { useQuery } from '@tanstack/react-query';
import { accountQueries } from '@/entities/account';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { DangerZone } from './danger-zone';
import { ProfileForm } from './profile-form';
import { SettingsSkeleton } from './settings-skeleton';

/** `/account/settings`: the customer's own details and the way to delete the account. */
export function SettingsPage() {
  const query = useQuery(accountQueries.profile());
  const profile = query.data?.account;

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <title>Settings · Fena Test Task</title>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Settings</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Keep your details up to date, or delete your account.
        </p>
      </header>
      {query.isPending ? <SettingsSkeleton /> : null}
      {query.isError ? (
        <LoadErrorAlert
          text="We could not load your settings."
          error={query.error}
          onRetry={query.refetch}
        />
      ) : null}
      {profile ? (
        <>
          <ProfileForm profile={profile} />
          <DangerZone email={profile.email} />
        </>
      ) : null}
    </div>
  );
}
