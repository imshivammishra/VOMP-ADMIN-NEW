// Developed by Builtify.

import { AdminShell } from '@/components/admin-shell';
import { RequireAdmin } from '@/lib/require-admin';

export function App(): JSX.Element {
  return (
    <RequireAdmin>
      <AdminShell />
    </RequireAdmin>
  );
}
