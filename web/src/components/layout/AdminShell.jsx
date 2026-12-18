import { Link, Outlet } from 'react-router';
import { LogOut } from 'lucide-react';
import { ShellFrame } from './AppShell.jsx';
import { WalletButton } from '../WalletButton.jsx';
import { useAdmin } from '../../context/AppProviders.jsx';
import { Badge, Button } from '../ui/index.js';
import { AdminLogin } from '../../pages/admin/AdminLogin.jsx';

const NAV = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/members', label: 'Members', end: true },
  { to: '/admin/members/new', label: 'Add member' },
  { to: '/admin/root', label: 'List root' },
  { to: '/admin/policies', label: 'Policies' },
  { to: '/admin/groups', label: 'Groups' },
  { to: '/admin/log', label: 'Access log' },
  { to: '/app', label: 'Back to the gate', phoneOnly: true },
];

export function AdminShell() {
  const { session, signOut } = useAdmin();
  return (
    <ShellFrame
      nav={NAV}
      stackTabs
      badge={<Badge tone="violet">Issuer</Badge>}
      topRight={
        <>
          <Link to="/app" className="hidden whitespace-nowrap text-[15px] font-semibold text-violet-500 hover:text-violet-600 md:inline">
            Back to the gate
          </Link>
          <WalletButton />
          {session && (
            <Button variant="ghost" size="sm" icon={LogOut} onClick={signOut}>
              Sign out
            </Button>
          )}
        </>
      }
    >
      {session ? <Outlet /> : <AdminLogin />}
    </ShellFrame>
  );
}
