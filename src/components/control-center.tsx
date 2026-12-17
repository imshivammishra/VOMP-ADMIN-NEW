// Developed by Builtify.

import { useEffect } from 'react';
import { Link } from 'react-router-dom';

import { AdminIcon, type AdminIconName } from '@/components/admin';
import { useWorkspacePreferences } from '@/lib/preferences';

function Kbd({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] border border-[var(--gray-200)] bg-white px-1 font-mono text-[9.5px] font-medium text-[var(--gray-500)] shadow-[0_1px_1px_rgba(0,0,0,0.03)]">
      {children}
    </kbd>
  );
}

function ControlToggle({
  icon,
  label,
  hint,
  checked,
  onChange,
}: {
  icon: AdminIconName;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-[6px] bg-white text-[var(--gray-500)] ring-1 ring-inset ring-[var(--gray-200)]">
          <AdminIcon name={icon} className="h-[13px] w-[13px]" />
        </span>
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-[var(--ink)]">{label}</p>
          <p className="truncate text-[10.5px] text-[var(--gray-500)]">{hint}</p>
        </div>
      </div>
      <div
        className="inline-flex shrink-0 rounded-md border border-[var(--gray-300)] bg-[var(--gray-100)] p-0.5"
        role="group"
        aria-label={label}
      >
        <button
          type="button"
          disabled={checked}
          onClick={() => onChange(true)}
          className={[
            'min-w-[58px] rounded-[4px] px-2 py-1 text-[9.5px] font-bold uppercase tracking-[0.05em] transition-colors disabled:cursor-not-allowed',
            checked
              ? 'bg-[#0a7a32] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_1px_2px_rgba(0,0,0,0.18)]'
              : 'bg-transparent text-[var(--gray-500)] hover:bg-white hover:text-[var(--ink)]',
          ].join(' ')}
        >
          On
        </button>
        <button
          type="button"
          disabled={!checked}
          onClick={() => onChange(false)}
          className={[
            'min-w-[58px] rounded-[4px] px-2 py-1 text-[9.5px] font-bold uppercase tracking-[0.05em] transition-colors disabled:cursor-not-allowed',
            !checked
              ? 'bg-[#1d1d1f] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_1px_2px_rgba(0,0,0,0.2)]'
              : 'bg-transparent text-[var(--gray-500)] hover:bg-white hover:text-[var(--ink)]',
          ].join(' ')}
        >
          Off
        </button>
      </div>
    </div>
  );
}

export function ControlCenter({
  onClose,
  onOpenPalette,
  onLogout,
}: {
  onClose: () => void;
  onOpenPalette: () => void;
  onLogout: () => void;
}): JSX.Element {
  const { preferences, update, reset } = useWorkspacePreferences();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const quickLinks: Array<{ href: string; label: string; icon: AdminIconName }> = [
    { href: '/settings', label: 'Settings', icon: 'settings' },
    { href: '/audit-log', label: 'Audit log', icon: 'shieldCheck' },
    { href: '/messaging', label: 'Messaging', icon: 'messaging' },
    { href: '/settings/sql-runner', label: 'SQL runner', icon: 'layers' },
  ];

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="false" aria-label="Control Center">
      <div className="absolute inset-0 bg-[var(--gray-900)]/10" onClick={onClose} />
      <div className="fade-in absolute right-3 top-[58px] w-[min(390px,calc(100vw-24px))] overflow-hidden rounded-[14px] border border-[var(--gray-200)] bg-[var(--gray-25)] shadow-[0_24px_70px_rgba(0,0,0,0.18),0_4px_14px_rgba(0,0,0,0.08)]">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--gray-150)] bg-white px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <AdminIcon name="sliders" className="h-[14px] w-[14px] text-[var(--accent)]" />
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--ink)]">Control Center</h2>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--gray-500)]">Workspace behaviour on this device.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Control Center"
            className="grid h-7 w-7 place-items-center rounded-[6px] text-[var(--gray-400)] hover:bg-[var(--gray-100)] hover:text-[var(--gray-700)]"
          >
            <AdminIcon name="close" className="h-[14px] w-[14px]" />
          </button>
        </div>

        <div className="max-h-[calc(100dvh-140px)] overflow-y-auto">
          <section className="border-b border-[var(--gray-150)] bg-white">
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <AdminIcon name="activity" className="h-[13px] w-[13px] text-[var(--gray-500)]" />
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--gray-500)]">Density</p>
              </div>
              <div className="flex rounded-[7px] border border-[var(--gray-200)] bg-[var(--gray-50)] p-0.5" role="group" aria-label="Interface density">
                {(['comfortable', 'compact'] as const).map((density) => (
                  <button
                    key={density}
                    type="button"
                    aria-pressed={preferences.density === density}
                    onClick={() => update({ density })}
                    className={[
                      'rounded-[5px] px-2 py-0.5 text-[10.5px] font-semibold transition-colors',
                      preferences.density === density
                        ? 'bg-white text-[var(--ink)] shadow-[0_1px_2px_rgba(0,0,0,0.08)] ring-1 ring-[var(--gray-200)]'
                        : 'text-[var(--gray-500)] hover:text-[var(--gray-700)]',
                    ].join(' ')}
                  >
                    {density === 'comfortable' ? 'Comfort' : 'Compact'}
                  </button>
                ))}
              </div>
            </div>

            <ControlToggle
              icon="zap"
              label="Reduce motion"
              hint="Instant menus and navigation"
              checked={preferences.reduceMotion}
              onChange={(value) => update({ reduceMotion: value })}
            />
            <ControlToggle
              icon="panelBottom"
              label="Status bar"
              hint="Connection, session and clock"
              checked={preferences.showStatusBar}
              onChange={(value) => update({ showStatusBar: value })}
            />
            <ControlToggle
              icon="bell"
              label="Notification badges"
              hint="Unread counts in the chrome"
              checked={preferences.notificationBadges}
              onChange={(value) => update({ notificationBadges: value })}
            />
            <ControlToggle
              icon="plus"
              label="Quick create"
              hint="New menu in the toolbar"
              checked={preferences.quickCreate}
              onChange={(value) => update({ quickCreate: value })}
            />
            <ControlToggle
              icon="clock"
              label="24-hour clock"
              hint="Status bar time format"
              checked={preferences.clock24h}
              onChange={(value) => update({ clock24h: value })}
            />
            <ControlToggle
              icon="panelLeft"
              label="Collapsed navigation"
              hint="Keep the sidebar as an icon rail"
              checked={preferences.sidebarCollapsed}
              onChange={(value) => update({ sidebarCollapsed: value })}
            />
          </section>

          <section className="border-b border-[var(--gray-150)] px-3.5 py-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--gray-400)]">Jump to</p>
            <div className="grid grid-cols-2 gap-1.5">
              {quickLinks.map(({ href, label, icon }) => (
                <Link
                  key={href}
                  to={href}
                  onClick={onClose}
                  className="flex items-center gap-2 rounded-[7px] border border-[var(--gray-150)] bg-white px-2.5 py-2 text-[11.5px] font-medium text-[var(--gray-700)] hover:border-[var(--gray-300)] hover:bg-[var(--gray-50)]"
                >
                  <AdminIcon name={icon} className="h-[13px] w-[13px] text-[var(--gray-400)]" />
                  <span className="truncate">{label}</span>
                </Link>
              ))}
            </div>
          </section>

          <section className="px-3.5 py-3">
            <div className="mb-2 flex items-center gap-2">
              <AdminIcon name="keyboard" className="h-3 w-3 text-[var(--gray-400)]" />
              <p className="text-[10px] font-bold uppercase tracking-[0.09em] text-[var(--gray-400)]">Keyboard</p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px] text-[var(--gray-600)]">
                <span>Open command palette</span>
                <span className="flex items-center gap-1">
                  <Kbd>⌘</Kbd>
                  <Kbd>K</Kbd>
                </span>
              </div>
              <div className="flex items-center justify-between text-[11.5px] text-[var(--gray-600)]">
                <span>Close a panel</span>
                <Kbd>esc</Kbd>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPalette();
              }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-[7px] bg-[var(--ink)] px-3 py-2 text-[11.5px] font-semibold text-white hover:bg-black"
            >
              <AdminIcon name="search" className="h-3 w-3" /> Search the workspace
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-[7px] border border-[var(--gray-200)] bg-white px-3 py-2 text-[11.5px] font-semibold text-[var(--gray-600)] hover:border-[var(--gray-300)] hover:text-[var(--ink)]"
            >
              <AdminIcon name="logout" className="h-3 w-3" /> Sign out of this workspace
            </button>
            <button
              type="button"
              onClick={reset}
              className="mt-1.5 w-full rounded-[7px] px-3 py-1.5 text-[10.5px] font-medium text-[var(--gray-400)] hover:text-[var(--gray-700)]"
            >
              Reset workspace preferences
            </button>
          </section>
        </div>

        <div className="flex items-center gap-1.5 border-t border-[var(--gray-150)] bg-white px-3.5 py-2 text-[10px] text-[var(--gray-400)]">
          <AdminIcon name="check" className="h-[11px] w-[11px] text-emerald-500" />
          Saved to this browser
        </div>
      </div>
    </div>
  );
}
