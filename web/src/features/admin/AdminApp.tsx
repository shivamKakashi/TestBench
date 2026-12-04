import { LoadingScreen } from '@/components/layout/CenterScreen';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useServerInfo } from '@/hooks/useServerInfo';
import { LoginScreen } from './auth/LoginScreen';
import { AdminDashboard } from './dashboard/AdminDashboard';
import { useAdminSession } from './useAdminSession';

/** Admin page (/admin): PIN login, then the dashboard. */
export default function AdminApp() {
  useDocumentTitle('Assessment Admin');
  const { info, error } = useServerInfo();
  const admin = useAdminSession(info);

  if (!info) return <LoadingScreen text={error ?? 'Loading…'} />;
  if (admin.phase === 'login') return <LoginScreen info={info} onToken={admin.signIn} />;
  if (admin.phase === 'connecting') return <LoadingScreen text="Connecting…" />;
  return <AdminDashboard admin={admin} />;
}
