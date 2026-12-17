// Developed by Builtify.

import { Outlet, useLocation } from 'react-router-dom';

import { AdminPage, AdminPageHeader, AdminStatusBadge } from '@/components/admin';
import { SettingsNav } from './components/SettingsNav';
import { getSettingsNavItem } from './settings-config';

export function SettingsLayout(): JSX.Element {
  const location = useLocation();
  const activeItem = getSettingsNavItem(location.pathname);

  return (
    <AdminPage className="min-h-full">
      <div className="shrink-0">
        <AdminPageHeader
          eyebrow="System"
          title="Settings"
          description="Manage public-safe runtime configuration for the website, support channels, campaign links, tracking, and operational controls."
          meta={<AdminStatusBadge label={activeItem.label} tone="default" />}
        />
      </div>

      <div className="grid min-h-0 gap-4 lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start">
        <div className="min-h-0 lg:sticky lg:top-0">
          <SettingsNav />
        </div>
        <div className="min-w-0 min-h-0 rounded-[16px]">
          <Outlet />
        </div>
      </div>
    </AdminPage>
  );
}