import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MailCheckIcon } from 'lucide-react';
import { LOGIN_LINK_TTL_MINUTES } from '@fena-test-task/shared';
import type { AuthKind } from '@/entities/session';
import { requestErrorMessage, useRequestLoginLink } from '@/features/auth/request-login-link';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Button } from '@/shared/ui/button';
import { EmailField } from '@/shared/ui/email-field';
import { FieldGroup } from '@/shared/ui/field';
import { Spinner } from '@/shared/ui/spinner';
import { emailFormSchema } from '../model/email-form';

interface LoginLinkFormProps {
  kind: AuthKind;
  /** Must already be a safe path. */
  next?: string | undefined;
}

/**
 * After sending it always says the same thing, whether or not an account exists, so the page can
 * never be used to find out who has an account.
 */
export function LoginLinkForm({ kind, next }: LoginLinkFormProps) {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const mutation = useRequestLoginLink(kind);
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const sent = mutation.isSuccess;

  // Move focus to the confirmation, so a screen reader announces it and keyboard users are not left
  // on a removed form.
  useEffect(() => {
    if (sent) sentHeading.current?.focus();
  }, [sent]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = emailFormSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError('Enter a valid email address, such as name@example.com.');
      return;
    }
    setFieldError(null);
    mutation.mutate({ email: parsed.data.email, ...(next ? { next } : {}) });
  }

  if (sent) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <div className="flex size-10 items-center justify-center rounded-full bg-muted text-foreground">
          <MailCheckIcon className="size-5" aria-hidden="true" />
        </div>
        <div className="flex flex-col gap-2">
          <h2
            ref={sentHeading}
            tabIndex={-1}
            className="text-lg font-semibold tracking-tight outline-none"
          >
            If an account exists, we&apos;ve sent a link
          </h2>
          <p className="text-sm text-muted-foreground">
            Check the inbox of {email.trim()}. The link works once and expires in{' '}
            {LOGIN_LINK_TTL_MINUTES} minutes. It can take a minute to arrive, so look in spam too.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={() => {
            mutation.reset();
          }}
        >
          Use a different email
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {mutation.isError ? <ErrorAlert>{requestErrorMessage(mutation.error)}</ErrorAlert> : null}
      <FieldGroup>
        <EmailField
          id="login-email"
          autoFocus
          value={email}
          hint="We email you a one time link. There is no password."
          error={fieldError}
          onChange={(value) => {
            setEmail(value);
            if (fieldError) setFieldError(null);
          }}
        />
      </FieldGroup>
      <Button type="submit" size="lg" className="h-10 w-full" disabled={mutation.isPending}>
        {mutation.isPending ? (
          <>
            <Spinner />
            Sending link
          </>
        ) : (
          'Email me a login link'
        )}
      </Button>
    </form>
  );
}
