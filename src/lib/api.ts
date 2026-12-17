// Developed by Builtify.

import { api as sdkApi, configureApiClient } from '@vomp/sdk';
import type { Session } from '@vomp/types';
import { useAuthStore, isAdmin } from './auth-store';

type SessionUser = Session['user'];

const apiBase =
  (import.meta.env.VITE_API_BASE as string | undefined) ??
  'http://localhost:4000';

let configured = false;

export function ensureApiConfigured(): void {
  if (configured) return;
  configureApiClient({
    baseUrl: apiBase,
    getAccessToken: () => useAuthStore.getState().accessToken,
  });
  installRefreshInterceptor();
  configured = true;
}

export const API_BASE = apiBase;

/**
 * Mutex / in-flight refresh promise so concurrent 401 responses fan into a
 * single `/admin/auth/refresh` round-trip. Subsequent failed requests await
 * the same promise then retry once. Refresh is never recursive: a 401 from
 * the refresh endpoint itself is fatal and forces logout.
 */
let inFlightRefresh: Promise<boolean> | null = null;

function isApiError(err: unknown): err is { status: number; url?: string } {
  return (
    typeof err === 'object' &&
    err !== null &&
    typeof (err as { status?: unknown }).status === 'number'
  );
}

function isRefreshUrl(url: string | undefined): boolean {
  return typeof url === 'string' && /\/admin\/auth\/(refresh|login|logout)\b/.test(url);
}

// Refresh endpoint: rotates the httpOnly refresh cookie and returns a fresh
// access token. Main API treats parallel refreshes with the same token as
// reuse and revokes the family, so every caller must go through the shared
// mutex above instead of calling `api.adminRefresh()` directly.
export function unwrapSession<T extends { accessToken?: string; user?: unknown }>(payload: unknown): T {
  const value = payload as { session?: T } | T | null | undefined;
  if (value && typeof value === 'object' && 'session' in value && value.session) {
    return value.session as T;
  }
  return (value ?? ({} as T)) as T;
}

export async function refreshAdminSession(): Promise<boolean> {
  if (inFlightRefresh) return inFlightRefresh;
  inFlightRefresh = (async () => {
    try {
      const raw = await sdkApi.adminRefresh();
      const session = unwrapSession<{ accessToken?: string; user?: { role?: SessionUser['role'] } & SessionUser }>(raw);
      if (session.accessToken && session.user && isAdmin(session.user.role)) {
        useAuthStore.getState().setSession(session.accessToken, session.user);
        return true;
      }
      useAuthStore.getState().clearSession();
      return false;
    } catch {
      useAuthStore.getState().clearSession();
      return false;
    } finally {
      // Allow the next 401 to trigger a fresh refresh attempt (with a short
      // tail delay so any other in-flight 401s queued just behind this one
      // still see the in-flight promise).
      setTimeout(() => {
        inFlightRefresh = null;
      }, 0);
    }
  })();
  return inFlightRefresh;
}

type AsyncFn = (...args: unknown[]) => Promise<unknown>;

/**
 * Wrap a single SDK method so that a 401 response (other than from
 * `/admin/auth/refresh` itself) triggers exactly one refresh attempt and
 * retries the original call on success.
 */
function withRefreshRetry<T extends AsyncFn>(name: string, fn: T): T {
  const wrapped = (async (...args: Parameters<T>) => {
    try {
      return await fn(...args);
    } catch (err) {
      if (!isApiError(err)) throw err;
      if (err.status !== 401) throw err;
      if (isRefreshUrl(err.url)) throw err;
      const refreshed = await refreshAdminSession();
      if (!refreshed) throw err;
      return fn(...args);
    }
  }) as T;
  Object.defineProperty(wrapped, 'name', { value: `withRefresh(${name})` });
  return wrapped;
}

type ApiObject = typeof sdkApi;

function wrapApi(source: ApiObject): ApiObject {
  const result = {} as Record<string, unknown>;
  for (const key of Object.keys(source) as Array<keyof ApiObject>) {
    const value = source[key];
    if (typeof value === 'function') {
      result[key as string] = withRefreshRetry(String(key), value as AsyncFn);
    } else {
      result[key as string] = value;
    }
  }
  return result as ApiObject;
}

/**
 * Admin-wrapped SDK client. Use this in admin React components instead of
 * `@vomp/sdk`'s `api` so 401s are auto-recovered through the admin refresh
 * cookie before bubbling to React Query.
 */

/**
 * Monkey-patches the SDK's exported `api` object in place so every existing
 * `import { api } from '@vomp/sdk'` in admin code transparently gets the
 * 401-retry behaviour without needing a sweeping import refactor. Only the
 * admin bundle calls this — the web bundle imports `@vomp/sdk` separately.
 */
function installRefreshInterceptor(): void {
  for (const key of Object.keys(sdkApi) as Array<keyof ApiObject>) {
    const value = sdkApi[key];
    if (typeof value === 'function') {
      (sdkApi as Record<string, unknown>)[key as string] = withRefreshRetry(
        String(key),
        value as AsyncFn,
      );
    }
  }
}
export const adminApi: ApiObject = wrapApi(sdkApi);

