import { Navigate, useSearchParams } from 'react-router';
import { destinationAfterLogin, safeNext, useSessionUser, type AuthKind } from '@/entities/session';
import { LoginLinkForm } from './login-link-form';
import { AuthShell } from './auth-shell';

interface LoginPageProps {
  kind: AuthKind;
}

/** `/login` for customers and `/admin/login` for admins: ask for a login link by email. */
export function LoginPage({ kind }: LoginPageProps) {
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const session = useSessionUser();

  // Someone who is already logged in has nothing to do here.
  if (session.user?.kind === kind) {
    return <Navigate to={destinationAfterLogin(kind, next)} replace />;
  }

  const title = kind === 'admin' ? 'Admin login' : 'Log in';
  return (
    <AuthShell kind={kind}>
      <title>{`${title} · Fena`}</title>
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">
            {kind === 'admin'
              ? 'Enter your admin email and we will send you a login link. Customer accounts cannot log in here.'
              : 'Enter your email and we will send you a login link.'}
          </p>
        </header>
        <LoginLinkForm kind={kind} next={next} />
      </div>
    </AuthShell>
  );
}
