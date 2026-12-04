import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2Icon, MailCheckIcon, TriangleAlertIcon } from 'lucide-react';
import { LOGIN_LINK_TTL_MINUTES } from '@fena-test-task/shared';
import type { AuthKind } from '@/entities/session';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { useRequestLoginLink } from '../api/request-login-link-mutation';
import { emailFormSchema } from '../model/email-form';
import { requestErrorMessage } from '../model/error-message';

interface LoginLinkFormProps {
  kind: AuthKind;
  /** Page to open after login, carried inside the link. Must already be a safe path. */
  next?: string | undefined;
}

/**
 * Email form that asks for a login link. After sending it always says the same thing, whether
 * or not an account exists, so the page can never be used to find out who has an account.
 */
export function LoginLinkForm({ kind, next }: LoginLinkFormProps) {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const mutation = useRequestLoginLink(kind);
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const sent = mutation.isSuccess;

  // Move focus to the confirmation, so a screen reader announces it and keyboard users are not left on a removed form.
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

  const errorId = 'login-email-error';
  const hintId = 'login-email-hint';

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {mutation.isError ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription>{requestErrorMessage(mutation.error)}</AlertDescription>
        </Alert>
      ) : null}
      <FieldGroup>
        <Field data-invalid={fieldError ? true : undefined}>
          <FieldLabel htmlFor="login-email">Email address</FieldLabel>
          <Input
            id="login-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoFocus
            required
            placeholder="name@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (fieldError) setFieldError(null);
            }}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? `${hintId} ${errorId}` : hintId}
            className="h-10 text-base"
          />
          <FieldDescription id={hintId}>
            We email you a one time link. There is no password.
          </FieldDescription>
          {fieldError ? <FieldError id={errorId}>{fieldError}</FieldError> : null}
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" className="h-10 w-full" disabled={mutation.isPending}>
        {mutation.isPending ? (
          <>
            <Loader2Icon className="animate-spin" aria-hidden="true" />
            Sending link
          </>
        ) : (
          'Email me a login link'
        )}
      </Button>
    </form>
  );
}
