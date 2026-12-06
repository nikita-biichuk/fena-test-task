import { LockKeyholeIcon } from 'lucide-react';
import { Navigate, useSearchParams } from 'react-router';
import { destinationAfterLogin, safeNext, useSessionUser, type AuthKind } from '@/entities/session';
import { AuthShell, LOGIN_COPY } from '@/widgets/auth-shell';
import { LoginLinkForm } from './login-link-form';

interface LoginPageProps {
  kind: AuthKind;
}

/** `/login` for customers and `/admin/login` for admins. */
export function LoginPage({ kind }: LoginPageProps) {
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const session = useSessionUser();

  if (session.user?.kind === kind) {
    return <Navigate to={destinationAfterLogin(kind, next)} replace />;
  }

  const { title, formLead } = LOGIN_COPY[kind];
  return (
    <AuthShell kind={kind}>
      <title>{`${title} · Fena Test Task`}</title>
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          {kind === 'admin' ? (
            <span
              aria-hidden="true"
              className="mb-2 flex size-12 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"
            >
              <LockKeyholeIcon className="size-6" />
            </span>
          ) : null}
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{formLead}</p>
        </header>
        <LoginLinkForm kind={kind} next={next} />
      </div>
    </AuthShell>
  );
}
