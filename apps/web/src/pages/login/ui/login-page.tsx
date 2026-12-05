import { Navigate, useSearchParams } from 'react-router';
import { destinationAfterLogin, safeNext, useSessionUser, type AuthKind } from '@/entities/session';
import { LoginLinkForm } from './login-link-form';
import { LOGIN_COPY } from '../config/copy';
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

  const { title, formLead } = LOGIN_COPY[kind];
  return (
    <AuthShell kind={kind}>
      <title>{`${title} · Fena Test Task`}</title>
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{formLead}</p>
        </header>
        <LoginLinkForm kind={kind} next={next} />
      </div>
    </AuthShell>
  );
}
