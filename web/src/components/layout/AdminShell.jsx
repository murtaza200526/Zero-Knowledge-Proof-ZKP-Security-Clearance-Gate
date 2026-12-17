import { Outlet } from 'react-router';
import { ArrowLeft, Building2, FileClock, GitBranch, LayoutGrid, LogOut, SlidersHorizontal, UserPlus, Users } from 'lucide-react';
import { ShellFrame, ServiceStatus } from './AppShell.jsx';
import { WalletButton } from '../WalletButton.jsx';
import { useAdmin } from '../../context/AppProviders.jsx';
import { Badge, Button } from '../ui/index.js';
import { AdminLogin } from '../../pages/admin/AdminLogin.jsx';

const NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutGrid, end: true },
  { to: '/admin/members', label: 'Members', icon: Users, end: true },
  { to: '/admin/members/new', label: 'Add member', icon: UserPlus },
  { to: '/admin/root', label: 'Member list root', icon: GitBranch },
  { to: '/admin/policies', label: 'Access policies', icon: SlidersHorizontal },
  { to: '/admin/groups', label: 'Groups', icon: Building2 },
  { to: '/admin/log', label: 'Access log', icon: FileClock },
];

export function AdminShell() {
  const { session, signOut } = useAdmin();
  return (
    <ShellFrame
      nav={NAV}
      badge={<Badge tone="violet">Issuer</Badge>}
      sidebarFooter={
        <div className="space-y-2">
          <Button to="/app" variant="ghost" size="sm" icon={ArrowLeft} className="w-full justify-start">
            Back to the gate
          </Button>
          <ServiceStatus />
        </div>
      }
      topRight={
        <>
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
