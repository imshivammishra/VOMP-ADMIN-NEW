// Developed by Builtify.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Button } from '@vomp/ui';
import { api } from '@vomp/sdk';

import { useAuthStore } from '@/lib/auth-store';
import { useToast } from '@/lib/toast';
import { toErrorMessage } from '@/lib/errors';

export function SecuritySettingsPage(): JSX.Element {
  const navigate = useNavigate();
  const { toast } = useToast();
  const clearSession = useAuthStore((s) => s.clearSession);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }
    if (currentPassword === newPassword) {
      setError('New password must be different from current password.');
      return;
    }

    setPending(true);
    try {
      await api.adminChangePassword({ currentPassword, newPassword });
      toast({
        tone: 'success',
        title: 'Password updated',
        description: 'Please sign in again with your new password.',
      });
      try {
        await api.adminLogout();
      } catch {
        // Session may already be invalidated by password change.
      }
      clearSession();
      navigate('/login', { replace: true });
    } catch (err) {
      const message = toErrorMessage(err, 'Could not change password.');
      setError(message);
      toast({ tone: 'error', title: 'Password change failed', description: message });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Account security</p>
          <h2 className="font-display text-2xl font-semibold text-foreground">Change admin password</h2>
          <p className="text-sm text-muted-foreground">
            Use your current password to set a new one. After a successful change, you will be signed out and must log in again.
          </p>
        </div>

        <form className="mt-6 space-y-4" onSubmit={(e) => void onSubmit(e)}>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Current password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none ring-primary/30 focus:ring-2"
              required
              minLength={8}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">New password</span>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none ring-primary/30 focus:ring-2"
              required
              minLength={8}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Confirm new password</span>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none ring-primary/30 focus:ring-2"
              required
              minLength={8}
            />
          </label>

          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          ) : null}

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button type="submit" disabled={pending}>
              {pending ? 'Updating password...' : 'Update password'}
            </Button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-medium">Password note</p>
        <p className="mt-1 text-amber-800">
          For the default seeded admin account, the initial password is configured by the API environment (<code>ADMIN_SEED_PASSWORD</code>).
          After you change it here, the new password is stored securely (hashed) and the seed value is no longer used for login.
        </p>
      </div>
    </div>
  );
}
