const SITE = 'Clearance Gate';
const TITLES = {
  '/': `${SITE} · Zero-knowledge access control`,
  '/app': 'Overview',
  '/app/verify': 'Verify access',
  '/app/credentials': 'Credentials',
  '/app/archive': 'Operations Archive',
  '/admin': 'Issuer console',
  '/admin/members': 'Members',
  '/admin/members/new': 'Add member',
  '/admin/root': 'List root',
  '/admin/policies': 'Policies',
  '/admin/groups': 'Groups',
  '/admin/log': 'Access log',
};

/** Browser tab title for a route. */
export function titleFor(pathname) {
  const path = pathname.replace(/(.)\/+$/, '$1');
  if (path === '/') return TITLES['/'];
  const name = TITLES[path] ?? (path.startsWith('/app/activity/') ? 'Verification result' : 'Page not found');
  return `${name} · ${SITE}`;
}
