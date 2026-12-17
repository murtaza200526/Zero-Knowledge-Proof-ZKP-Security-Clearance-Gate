import { useEffect } from 'react';
import { useAdmin } from '../../context/AppProviders.jsx';
import { useAsync } from '../../lib/useAsync.js';

/** Loads admin data with the session token; an expired token signs the issuer out. */
export function useAdminQuery(fn, deps = []) {
  const { session, signOut } = useAdmin();
  const q = useAsync(() => fn(session.token), [session?.token, ...deps], { enabled: !!session });
  useEffect(() => {
    if (q.error?.status === 401) signOut();
  }, [q.error, signOut]);
  return q;
}
