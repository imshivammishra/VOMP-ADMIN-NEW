// Developed by Builtify.

import { NavLink } from 'react-router-dom';

import { AdminIcon } from '@/components/admin';
import { settingsNavItems } from '../settings-config';

export function SettingsNav(): JSX.Element {
  return (
    <nav aria-label="Settings sections" className="min-h-0">
      <div className="-mx-4 overflow-x-auto px-4 pb-1 lg:mx-0 lg:max-h-[calc(100dvh-12rem)] lg:overflow-y-auto lg:px-0 lg:pb-0">
        <div className="flex gap-2 lg:flex-col lg:rounded-[16px] lg:border lg:border-slate-200/80 lg:bg-white lg:p-2.5 lg:shadow-sm">
          <p className="hidden px-2 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 lg:block">Sections</p>
          {settingsNavItems.map((item) => (
            <NavLink
              key={item.key}
              to={item.to}
              end={item.to === '/settings'}
              className={({ isActive }) =>
                [
                  'inline-flex min-w-max items-center gap-3 rounded-[10px] border px-3.5 py-2.5 text-[13px] font-medium transition lg:min-w-0',
                  isActive
                    ? 'border-[#0071e3] bg-[#0071e3] text-white shadow-[0_6px_18px_rgba(0,113,227,0.22)]'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 lg:border-transparent lg:bg-transparent',
                ].join(' ')
              }
            >
              <AdminIcon name={item.icon} className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}
        </div>
      </div>
    </nav>
  );
}