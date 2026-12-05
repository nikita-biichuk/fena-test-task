import { useSearchParams } from 'react-router';
import type { AuthKind } from '@/entities/session';
import { AuthShell, LOGIN_COPY } from '@/widgets/auth-shell';
import { OpenSessionPanel } from './open-session-panel';

interface LoginVerifyPageProps {
  kind: AuthKind;
}

/** The page a login link opens (`/login/verify`, `/admin/login/verify`): confirm and start the session. */
export function LoginVerifyPage({ kind }: LoginVerifyPageProps) {
  const [params] = useSearchParams();
  return (
    <AuthShell kind={kind}>
      <title>Confirm your login · Fena Test Task</title>
      <div className="flex flex-col gap-8">
        <h1 className="text-2xl font-semibold tracking-tight">{LOGIN_COPY[kind].title}</h1>
        <OpenSessionPanel kind={kind} next={params.get('next')} />
      </div>
    </AuthShell>
  );
}
