// Developed by Builtify.

import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '@vomp/sdk';

import { AdminIcon } from '@/components/admin';
import { isAdmin, useAuthStore } from '@/lib/auth-store';
import { unwrapSession } from '@/lib/api';
import { toErrorMessage } from '@/lib/errors';

export function LoginPage(): JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((state) => state.setSession);
  const fromState =
    (location.state as { from?: string; unauthorized?: boolean } | null) ?? null;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState<string | null>(
    fromState?.unauthorized ? 'This account does not have admin access.' : null,
  );
  const [pending, setPending] = useState(false);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);

    const trimmed = username.trim().toLowerCase();
    if (trimmed.length < 3) {
      setError('Enter your admin username.');
      return;
    }
    if (password.length < 8) {
      setError('Enter your admin password.');
      return;
    }

    setPending(true);
    try {
      const raw = await api.adminLogin({ username: trimmed, password });
      const session = unwrapSession<{ accessToken?: string; user?: { role?: 'USER' | 'ADMIN' | 'SUPER_ADMIN'; id: string; mobile: string; name: string | null } }>(raw);

      if (!session.accessToken || !session.user || !isAdmin(session.user.role)) {
        setError('This account does not have admin access.');
        return;
      }

      setSession(session.accessToken, session.user as any);
      const destination =
        fromState?.from && fromState.from !== '/login' ? fromState.from : '/';
      navigate(destination, { replace: true });
    } catch (loginError) {
      const status = (loginError as { status?: unknown } | null)?.status;
      setError(
        status === 429
          ? 'Too many sign-in attempts. Wait about a minute, then try again.'
          : toErrorMessage(loginError, 'Could not sign in. Check your credentials and try again.'),
      );
    } finally {
      setPending(false);
    }
  }

  function handleCapsLock(event: React.KeyboardEvent<HTMLInputElement>): void {
    if (typeof event.getModifierState === 'function') {
      setCapsLock(event.getModifierState('CapsLock'));
    }
  }

  return (
    <div className="relative flex h-dvh min-h-dvh items-center justify-center overflow-hidden bg-[#0f1012] px-4 text-white">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_-10%,rgba(0,113,227,0.28),transparent_60%),radial-gradient(ellipse_45%_40%_at_80%_100%,rgba(255,255,255,0.06),transparent_60%)]" />
        <div className="absolute inset-0 opacity-[0.18] [background-image:linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:72px_72px]" />
      </div>

      <main className="relative z-10 w-full max-w-[420px]">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-[18px] bg-white/[0.08] shadow-[0_0_0_1px_rgba(255,255,255,0.10),0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl">
            <img src="/brand/vomp-logo.png" alt="" width={34} height={34} className="rounded-[10px]" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/45">Venue On My Plate</p>
          <h1 className="mt-3 text-[30px] font-semibold tracking-[-0.04em] text-white sm:text-[34px]">Admin sign in</h1>
          <p className="mt-2 text-[13px] text-white/45">Secure access to the workspace.</p>
        </div>

        <div className="rounded-[24px] border border-white/10 bg-white/[0.06] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.45)] backdrop-blur-2xl sm:p-7">
          <form onSubmit={handleLogin} className="space-y-4" noValidate>
            <div>
              <label htmlFor="signin-username" className="mb-2 block text-[12px] font-medium text-white/72">
                Username
              </label>
              <div className="relative">
                <AdminIcon name="user" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                <input
                  id="signin-username"
                  className="h-12 w-full rounded-[14px] border border-white/10 bg-white/[0.05] pl-10 pr-4 text-[14px] text-white outline-none transition placeholder:text-white/28 focus:border-[#4da3ff] focus:bg-white/[0.08] focus:ring-4 focus:ring-[#0071e3]/20"
                  type="text"
                  autoComplete="username"
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  autoFocus
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="Enter username"
                  aria-invalid={error ? true : undefined}
                />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <label htmlFor="signin-password" className="block text-[12px] font-medium text-white/72">
                  Password
                </label>
                {capsLock ? <span className="text-[11px] text-amber-300">Caps Lock is on</span> : null}
              </div>
              <div className="relative">
                <AdminIcon name="lock" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                <input
                  id="signin-password"
                  className="h-12 w-full rounded-[14px] border border-white/10 bg-white/[0.05] pl-10 pr-12 text-[14px] text-white outline-none transition placeholder:text-white/28 focus:border-[#4da3ff] focus:bg-white/[0.08] focus:ring-4 focus:ring-[#0071e3]/20"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyUp={handleCapsLock}
                  onKeyDown={handleCapsLock}
                  onBlur={() => setCapsLock(false)}
                  placeholder="Enter password"
                  aria-invalid={error ? true : undefined}
                />
                <button
                  type="button"
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-[10px] text-white/45 transition hover:bg-white/[0.08] hover:text-white"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  <AdminIcon name={showPassword ? 'eyeOff' : 'eye'} className="h-4 w-4" />
                </button>
              </div>
            </div>

            {error ? (
              <div className="rounded-[14px] border border-red-400/20 bg-red-500/10 px-3.5 py-3 text-[12px] text-red-200" role="alert">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[#0071e3] px-4 text-[14px] font-semibold text-white shadow-[0_10px_30px_rgba(0,113,227,0.35)] transition hover:bg-[#0077ed] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={pending}
            >
              {pending ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />
                  Signing in…
                </>
              ) : (
                <>
                  Sign in
                  <AdminIcon name="arrowRight" className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-[11px] text-white/30">
          <span className="inline-flex items-center gap-1.5"><AdminIcon name="lock" className="h-3 w-3" />Encrypted session · Authorized access only</span>
        </p>
      </main>
    </div>
  );
}
