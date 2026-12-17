// Developed by Builtify.

import { Link } from 'react-router-dom';

import { AdminIcon, AdminPanel, AdminStatusBadge, type AdminStatusTone } from '@/components/admin';

export function SettingsStatusCard({
  title,
  description,
  to,
  icon,
  statusLabel,
  statusTone = 'default',
}: {
  title: string;
  description: string;
  to: string;
  icon: Parameters<typeof AdminIcon>[0]['name'];
  statusLabel?: string;
  statusTone?: AdminStatusTone;
}): JSX.Element {
  return (
    <AdminPanel
      title={title}
      actions={
        statusLabel ? <AdminStatusBadge label={statusLabel} tone={statusTone} /> : null
      }
      className="h-full"
    >
      <div className="flex h-full flex-col gap-4">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-[10px] bg-slate-100 text-slate-700">
          <AdminIcon name={icon} className="h-5 w-5" />
        </div>
        <p className="text-sm leading-6 text-slate-500">{description}</p>
        <div className="mt-auto">
          <Link to={to} className="admin-btn-secondary inline-flex">
            Manage
            <AdminIcon name="arrowRight" className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </AdminPanel>
  );
}