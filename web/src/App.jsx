import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { Landing } from './pages/landing/Landing.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { AdminShell } from './components/layout/AdminShell.jsx';
import { Dashboard } from './pages/app/Dashboard.jsx';
import { Verify } from './pages/app/Verify.jsx';
import { Credentials } from './pages/app/Credentials.jsx';
import { Archive } from './pages/app/Archive.jsx';
import { ActivityDetail } from './pages/app/ActivityDetail.jsx';
import { AdminOverview } from './pages/admin/AdminOverview.jsx';
import { Members } from './pages/admin/Members.jsx';
import { AddMember } from './pages/admin/AddMember.jsx';
import { RootPublish } from './pages/admin/RootPublish.jsx';
import { Policies } from './pages/admin/Policies.jsx';
import { Groups } from './pages/admin/Groups.jsx';
import { AccessLog } from './pages/admin/AccessLog.jsx';
import { NotFound } from './pages/NotFound.jsx';

function ScrollToTop() {
  const { pathname, hash } = useLocation();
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
  return (
    <>
      <ScrollToTop />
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
    </>
  );
}
