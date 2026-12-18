import { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { Landing } from './pages/landing/Landing.jsx';
import { NotFound } from './pages/NotFound.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { titleFor } from './lib/titles.js';

// The member app and issuer console load on demand; the landing page doesn't pay for them.
const page = (loader, name) => lazy(() => loader().then((m) => ({ default: m[name] })));
const AppShell = page(() => import('./components/layout/AppShell.jsx'), 'AppShell');
const AdminShell = page(() => import('./components/layout/AdminShell.jsx'), 'AdminShell');
const Dashboard = page(() => import('./pages/app/Dashboard.jsx'), 'Dashboard');
const Verify = page(() => import('./pages/app/Verify.jsx'), 'Verify');
const Credentials = page(() => import('./pages/app/Credentials.jsx'), 'Credentials');
const Archive = page(() => import('./pages/app/Archive.jsx'), 'Archive');
const ActivityDetail = page(() => import('./pages/app/ActivityDetail.jsx'), 'ActivityDetail');
const AdminOverview = page(() => import('./pages/admin/AdminOverview.jsx'), 'AdminOverview');
const Members = page(() => import('./pages/admin/Members.jsx'), 'Members');
const AddMember = page(() => import('./pages/admin/AddMember.jsx'), 'AddMember');
const RootPublish = page(() => import('./pages/admin/RootPublish.jsx'), 'RootPublish');
const Policies = page(() => import('./pages/admin/Policies.jsx'), 'Policies');
const Groups = page(() => import('./pages/admin/Groups.jsx'), 'Groups');
const AccessLog = page(() => import('./pages/admin/AccessLog.jsx'), 'AccessLog');

function PageLoading() {
  return <div className="min-h-dvh bg-ink-900" aria-busy="true" />;
}

function RouteEffects() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    document.title = titleFor(pathname);
  }, [pathname]);
  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
      return;
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

export function App() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname}>
      <RouteEffects />
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/app" element={<AppShell />}>
            <Route index element={<Dashboard />} />
            <Route path="verify" element={<Verify />} />
            <Route path="credentials" element={<Credentials />} />
            <Route path="archive" element={<Archive />} />
            <Route path="activity/:id" element={<ActivityDetail />} />
          </Route>
          <Route path="/admin" element={<AdminShell />}>
            <Route index element={<AdminOverview />} />
            <Route path="members" element={<Members />} />
            <Route path="members/new" element={<AddMember />} />
            <Route path="root" element={<RootPublish />} />
            <Route path="policies" element={<Policies />} />
            <Route path="groups" element={<Groups />} />
            <Route path="log" element={<AccessLog />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
