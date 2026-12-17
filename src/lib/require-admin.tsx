// Developed by Builtify.

import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { isAdmin, useAuthStore } from './auth-store';
import { refreshAdminSession } from './api';

export function RequireAdmin({ children }: { children: JSX.Element }): JSX.Element {
  const location = useLocation();
  const { accessToken, user, clearSession } = useAuthStore();
  const [hydrated, setHydrated] = useState(() => useAuthStore.persist.hasHydrated());
  const [sessionChecked, setSessionChecked] = useState(false);

  useEffect(() => {
    if (useAuthStore.persist.hasHydrated()) {
      setHydrated(true);
      return undefined;
    }

    const unsubscribe = useAuthStore.persist.onFinishHydration(() => {
      setHydrated(true);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!hydrated || sessionChecked) return;

    let cancelled = false;

    async function checkSession(): Promise<void> {
      try {
        // Shared mutex: React StrictMode mounts effects twice in dev and the
        // main API revokes a refresh-token family on parallel reuse, so both
        // checks must collapse into a single /admin/auth/refresh round-trip.
        const refreshed = await refreshAdminSession();
        if (cancelled) return;
        if (!refreshed && (!accessToken || !user)) {
          clearSession();
        }
      } catch {
        if (!cancelled && (!accessToken || !user)) {
          clearSession();
        }
      } finally {
        if (!cancelled) {
          setSessionChecked(true);
        }
      }
    }

    checkSession();

    return () => {
      cancelled = true;
    };
  }, [hydrated, sessionChecked, clearSession, accessToken, user]);

  if (!hydrated || !sessionChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-6">
        <p className="font-body-md text-body-md text-on-surface-variant">Checking your admin session…</p>
      </main>
    );
  }

  if (!accessToken || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  if (!isAdmin(user.role)) {
    return <Navigate to="/login" state={{ unauthorized: true }} replace />;
  }
  return children;
}
