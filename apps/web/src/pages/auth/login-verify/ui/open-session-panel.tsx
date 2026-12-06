import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { TriangleAlertIcon } from 'lucide-react';
import { destinationAfterLogin, loginUrl, type AuthKind } from '@/entities/session';
import { SupportLink } from '@/entities/support';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { LOGIN_COPY } from '@/widgets/auth-shell';
import { useOpenSession } from '../api/open-session-mutation';
import { MISSING_TOKEN, refusalFor, type Refusal } from '../model/refusal';

interface OpenSessionPanelProps {
  kind: AuthKind;
  next: string | null;
}

/** Confirms a login link; nothing is sent until the person presses the button. */
export function OpenSessionPanel({ kind, next }: OpenSessionPanelProps) {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const mutation = useOpenSession(kind);
  const heading = useRef<HTMLHeadingElement>(null);
  // The token sits in the address fragment, so no server ever sees it in a URL.
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('token');

  const refusal: Refusal | null = !token
    ? MISSING_TOKEN
    : mutation.isError
      ? refusalFor(mutation.error)
      : null;

  // Focus the refusal heading to announce it (a role="alert" too would be read twice).
  useEffect(() => {
    if (refusal) heading.current?.focus();
  }, [refusal]);

  // Only the button sends the token, so a mail scanner that opens the link cannot use it up.
  function confirm() {
    if (!token) return;
    mutation.mutate(token, {
      onSuccess: () => {
        void navigate(destinationAfterLogin(kind, next), { replace: true });
      },
    });
  }

  if (refusal) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <TriangleAlertIcon className="size-5" aria-hidden="true" />
        </div>
        <div className="flex flex-col gap-2">
          <h2
            ref={heading}
            tabIndex={-1}
            className="text-lg font-semibold tracking-tight outline-none"
          >
            {refusal.title}
          </h2>
          <p className="text-sm text-muted-foreground">
            {refusal.description} {refusal.support ? <SupportLink /> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {refusal.final ? null : refusal.needsNewLink ? (
            <Button asChild>
              <Link to={loginUrl(kind, next ?? undefined)} replace>
                Request a new link
              </Link>
            </Button>
          ) : (
            <Button onClick={confirm}>Try again</Button>
          )}
        </div>
      </div>
    );
  }

  const target = LOGIN_COPY[kind].verifyTarget;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold tracking-tight">Ready to log in</h2>
        <p className="text-sm text-muted-foreground">
          Press the button to continue to {target}. This step keeps your login link safe from email
          scanners.
        </p>
      </div>
      <Button
        type="button"
        size="lg"
        className="w-full"
        onClick={confirm}
        disabled={mutation.isPending || mutation.isSuccess}
        autoFocus
      >
        {mutation.isPending || mutation.isSuccess ? (
          <>
            <Spinner />
            Logging you in
          </>
        ) : (
          `Continue to ${target}`
        )}
      </Button>
      <p role="status" className="sr-only">
        {mutation.isPending ? 'Logging you in' : ''}
      </p>
    </div>
  );
}
