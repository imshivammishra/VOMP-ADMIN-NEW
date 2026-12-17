// Developed by Builtify.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@vomp/sdk';

import { AdminIcon, type AdminIconName } from '@/components/admin';
import { CommandPalette, SearchTrigger } from '@/components/command-palette';
import { ControlCenter } from '@/components/control-center';
import { maskMobileNumber } from '@/lib/formatting';
import { useAuthStore } from '@/lib/auth-store';
import { getRouteMeta } from '@/lib/route-meta';
import { useWorkspacePreferences } from '@/lib/preferences';
import {
  WORKSPACE_NAV_SECTIONS,
  WORKSPACE_QUICK_ACTIONS,
  findActiveNav,
  isNavItemActive,
  type WorkspaceNavItem,
} from '@/lib/workspace-nav';

const AVATAR_HUES = ['#0071e3', '#34c759', '#ff9500', '#af52de', '#5856d6', '#8e8e93'];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return '?';
  return parts.map((part) => part.charAt(0).toUpperCase()).join('');
}

function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }): JSX.Element {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  const background = AVATAR_HUES[hash % AVATAR_HUES.length];
  return (
    <span
      aria-hidden="true"
      className={[
        'inline-flex shrink-0 items-center justify-center rounded-full font-medium text-white',
        size === 'sm' ? 'h-7 w-7 text-[12px]' : 'h-8 w-8 text-[13px]',
      ].join(' ')}
      style={{ background }}
    >
      {initials(name)}
    </span>
  );
}

export function AdminShell(): JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();
  const { clearSession } = useAuthStore();
  const user = useAuthStore((state) => state.user);
  const { preferences, update } = useWorkspacePreferences();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  async function handleRefresh(): Promise<void> {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries();
    } finally {
      window.setTimeout(() => setRefreshing(false), 450);
    }
  }

  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [controlOpen, setControlOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const [clock, setClock] = useState('');
  const collapseButtonRef = useRef<HTMLButtonElement>(null);

  const collapsed = preferences.sidebarCollapsed;
  const compact = preferences.density === 'compact';
  const meta = getRouteMeta(location.pathname);
  const active = useMemo(() => findActiveNav(location.pathname), [location.pathname]);
  const displayName = user?.name?.trim() || 'Admin user';
  const roleLabel = user?.role === 'SUPER_ADMIN' ? 'Super admin' : 'Administrator';
  const secondaryLine = user?.mobile ? maskMobileNumber(user.mobile) : 'Venue On My Plate';

  useEffect(() => {
    document.title = `${meta.title} · Venue On My Plate Admin`;
  }, [meta.title]);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
    setQuickOpen(false);
    setControlOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  useEffect(() => {
    const tick = () => {
      setClock(
        new Date().toLocaleTimeString(undefined, {
          hour: '2-digit',
          minute: '2-digit',
          hour12: !preferences.clock24h,
        }),
      );
    };
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [preferences.clock24h]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function handleLogout(): Promise<void> {
    try {
      await api.adminLogout();
    } catch {
      // Best effort only. The refresh family may already be invalid.
    }
    clearSession();
    setMobileOpen(false);
    navigate('/login', { replace: true });
  }

  function navLink(item: WorkspaceNavItem, onNavigate?: () => void, forceExpanded?: boolean): JSX.Element {
    const isCollapsed = forceExpanded ? false : collapsed;
    const isActive = isNavItemActive(location.pathname, item);
    return (
      <Link
        key={item.href}
        to={item.href}
        onClick={onNavigate}
        title={isCollapsed ? item.label : undefined}
        aria-current={isActive ? 'page' : undefined}
        className={[
          'group relative flex items-center rounded-[7px] font-medium transition-colors duration-100',
          compact ? 'gap-2 px-2 py-[5px] text-[12px]' : 'gap-2.5 px-2.5 py-[7px] text-[12.5px]',
          isActive
            ? 'bg-white/[0.09] font-semibold text-white'
            : 'text-white/60 hover:bg-white/[0.055] hover:text-white/90',
          isCollapsed && 'justify-center px-0',
        ].join(' ')}
      >
        {isActive ? (
          <span
            aria-hidden="true"
            className="absolute inset-y-1 left-0 w-[2.5px] rounded-full bg-[var(--accent)] shadow-[0_0_8px_rgba(0,113,227,0.55)]"
          />
        ) : null}
        <AdminIcon
          name={item.icon}
          className={[
            'shrink-0 transition-colors',
            compact ? 'h-[14px] w-[14px]' : 'h-[15px] w-[15px]',
            isActive ? 'text-white' : 'text-white/30 group-hover:text-white/70',
          ].join(' ')}
        />
        {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
      </Link>
    );
  }

  const sidebarContent = (onNavigate?: () => void, forceExpanded?: boolean): JSX.Element => {
    const isCollapsed = forceExpanded ? false : collapsed;
    return (
      <>
        <div
          className={[
            'flex shrink-0 items-center border-b border-white/[0.07]',
            isCollapsed ? 'h-[52px] justify-center px-2' : 'h-[54px] gap-2.5 px-3',
          ].join(' ')}
        >
          <Link
            to="/"
            onClick={onNavigate}
            className="flex min-w-0 items-center gap-2.5"
            aria-label="Venue On My Plate admin home"
          >
            <img
              src="/brand/vomp-logo.png"
              alt=""
              className="h-7 w-7 shrink-0 rounded-[7px] object-cover ring-1 ring-white/10"
            />
            {!isCollapsed ? (
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold tracking-[-0.015em] text-white/90">Venue On My Plate</p>
                <p className="mt-px text-[9px] font-medium uppercase tracking-[0.11em] text-white/35">Admin workspace</p>
              </div>
            ) : null}
          </Link>
        </div>

        <div className={['shrink-0', isCollapsed ? 'px-2 pt-2' : 'px-2 pt-2.5'].join(' ')}>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            title="Search workspace"
            className={[
              'flex w-full items-center rounded-[7px] border border-white/[0.08] bg-white/[0.035] text-white/40 transition-colors hover:border-white/[0.16] hover:bg-white/[0.06] hover:text-white/75',
              isCollapsed ? 'h-8 justify-center' : 'gap-2 px-2.5 py-[6px] text-[11.5px]',
            ].join(' ')}
          >
            <AdminIcon name="search" className="h-[13px] w-[13px]" />
            {!isCollapsed ? (
              <>
                <span className="flex-1 text-left">Search workspace</span>
                <span className="flex items-center gap-0.5 text-[9px] text-white/30">
                  <kbd className="rounded border border-white/10 bg-white/[0.04] px-1">⌘</kbd>
                  <kbd className="rounded border border-white/10 bg-white/[0.04] px-1">K</kbd>
                </span>
              </>
            ) : null}
          </button>
        </div>

        <nav
          className={['flex-1 overflow-y-auto', isCollapsed ? 'space-y-3 px-2 py-2.5' : 'space-y-3.5 px-2 py-3'].join(' ')}
          aria-label="Primary"
        >
          {WORKSPACE_NAV_SECTIONS.map((section) => (
            <div key={section.title}>
              {!isCollapsed ? (
                <p className="mb-1 px-2 text-[9.5px] font-semibold uppercase tracking-[0.11em] text-white/30">
                  {section.title}
                </p>
              ) : null}
              <div className="space-y-0.5">{section.items.map((item) => navLink(item, onNavigate, forceExpanded))}</div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-white/[0.07] p-1.5">
          <div
            className={[
              'flex items-center rounded-[7px] transition-colors hover:bg-white/[0.055]',
              isCollapsed ? 'justify-center p-1.5' : 'gap-2.5 px-2 py-1.5',
            ].join(' ')}
          >
            <Avatar name={displayName} size="sm" />
            {!isCollapsed ? (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-semibold text-white/90">{displayName}</p>
                  <p className="truncate text-[9.5px] text-white/40">{roleLabel}</p>
                </div>
                <Link
                  to="/settings"
                  title="Workspace settings"
                  className="shrink-0 rounded-[6px] p-1.5 text-white/35 transition-colors hover:bg-white/10 hover:text-white/80"
                  aria-label="Workspace settings"
                >
                  <AdminIcon name="settings" className="h-[13px] w-[13px]" />
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  className="shrink-0 rounded-[6px] p-1.5 text-white/35 transition-colors hover:bg-white/10 hover:text-white/80"
                  aria-label="Sign out"
                >
                  <AdminIcon name="logout" className="h-[13px] w-[13px]" />
                </button>
              </>
            ) : null}
          </div>
        </div>
      </>
    );
  };

  const iconButton =
    'relative grid h-8 w-8 place-items-center rounded-[7px] text-[var(--gray-500)] transition-colors hover:bg-[var(--gray-100)] hover:text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]';

  const mobileNav: Array<{ href: string; label: string; icon: AdminIconName; active: boolean }> = [
    { href: '/', label: 'Home', icon: 'home', active: location.pathname === '/' },
    { href: '/venues', label: 'Venues', icon: 'venue', active: location.pathname === '/venues' || location.pathname.startsWith('/venues/') },
    { href: '/enquiries', label: 'Enquiries', icon: 'enquiry', active: location.pathname.startsWith('/enquiries') },
    { href: '/messaging', label: 'Messaging', icon: 'messaging', active: location.pathname.startsWith('/messaging') },
    { href: '/settings', label: 'Settings', icon: 'settings', active: location.pathname.startsWith('/settings') },
  ];

  return (
    <div className="ws-shell flex h-dvh max-h-dvh w-full max-w-full min-w-0 overflow-hidden bg-[var(--app-bg)]">
      <a
        href="#workspace-main"
        className="sr-only z-[100] rounded-[8px] bg-[var(--ink)] px-3 py-2 text-[12px] font-semibold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        className={[
          'relative hidden h-full shrink-0 flex-col border-r border-white/[0.06] bg-[#161618] lg:flex',
          collapsed ? 'w-[62px]' : 'w-[232px]',
        ].join(' ')}
        aria-label="Workspace navigation"
      >
        {sidebarContent()}
        <button
          ref={collapseButtonRef}
          type="button"
          onClick={() => update({ sidebarCollapsed: !collapsed })}
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          className="absolute -right-3 top-[18px] z-20 hidden h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-[#1d1d1f] text-white/60 shadow-[0_4px_14px_rgba(0,0,0,0.45)] ring-1 ring-black/20 transition hover:scale-105 hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-white lg:flex"
        >
          <AdminIcon name={collapsed ? 'chevronRight' : 'chevronLeft'} className="h-3.5 w-3.5" />
        </button>
      </aside>

      {/* Mobile navigation */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Workspace navigation">
          <div className="fade-in absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="fade-in absolute left-0 top-0 flex h-full w-[280px] flex-col border-r border-white/[0.06] bg-[#161618] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute right-2 top-2.5 z-10 grid h-8 w-8 place-items-center rounded-[6px] text-white/50 hover:bg-white/10 hover:text-white/85"
            >
              <AdminIcon name="close" className="h-[15px] w-[15px]" />
            </button>
            {sidebarContent(() => setMobileOpen(false), true)}
          </aside>
        </div>
      ) : null}

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={[
            'relative z-30 flex shrink-0 items-center gap-2 border-b border-[var(--gray-150)] bg-white px-2.5 sm:px-3.5',
            compact ? 'h-[46px]' : 'h-[52px]',
          ].join(' ')}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className={[iconButton, 'lg:hidden'].join(' ')}
            aria-label="Open navigation"
          >
            <AdminIcon name="menu" className="h-[17px] w-[17px]" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[var(--gray-400)]">
              {active?.section.title ?? meta.eyebrow ?? 'Workspace'}
            </p>
            <h1 className="truncate text-[12.5px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
              {active?.item.label ?? meta.title ?? 'Workspace'}
            </h1>
          </div>

          <div className="hidden md:block">
            <SearchTrigger onOpen={() => setPaletteOpen(true)} />
          </div>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className={[iconButton, 'md:hidden'].join(' ')}
            aria-label="Search workspace"
          >
            <AdminIcon name="search" className="h-4 w-4" />
          </button>

          {preferences.quickCreate ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setQuickOpen((value) => !value);
                  setMenuOpen(false);
                  setControlOpen(false);
                }}
                aria-expanded={quickOpen}
                aria-label="Create new"
                className="flex h-8 items-center gap-1.5 rounded-[7px] bg-[var(--accent)] px-2.5 text-[11.5px] font-semibold text-white shadow-[0_1px_2px_rgba(0,113,227,0.35)] transition-colors hover:bg-[var(--accent-hover)] active:bg-[var(--accent-active)]"
              >
                <AdminIcon name="plus" className="h-[13px] w-[13px]" />
                <span className="hidden sm:inline">New</span>
                <AdminIcon name="chevronDown" className="hidden h-[11px] w-[11px] opacity-80 sm:block" />
              </button>
              {quickOpen ? (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setQuickOpen(false)} />
                  <div className="fade-in absolute right-0 top-[calc(100%+7px)] z-50 w-[260px] overflow-hidden rounded-[10px] border border-[var(--gray-200)] bg-white shadow-[0_16px_40px_rgba(0,0,0,0.14)]">
                    <div className="border-b border-[var(--gray-100)] bg-[var(--gray-25)] px-3 py-2">
                      <p className="text-[9.5px] font-bold uppercase tracking-[0.09em] text-[var(--gray-400)]">Create</p>
                    </div>
                    <div className="p-1">
                      {WORKSPACE_QUICK_ACTIONS.map(({ href, label, hint, icon }) => (
                        <Link
                          key={href}
                          to={href}
                          onClick={() => setQuickOpen(false)}
                          className="flex items-start gap-2.5 rounded-[7px] px-2.5 py-2 hover:bg-[var(--gray-50)]"
                        >
                          <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-[6px] bg-[var(--accent-soft)] text-[var(--accent)]">
                            <AdminIcon name={icon} className="h-3 w-3" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[12px] font-semibold text-[var(--ink)]">{label}</span>
                            <span className="block truncate text-[10.5px] text-[var(--gray-500)]">{hint}</span>
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => { void handleRefresh(); }}
            className={iconButton}
            aria-label="Refresh data"
            title="Refresh"
          >
            <AdminIcon name="refresh" className={['h-4 w-4', refreshing ? 'animate-spin' : ''].join(' ')} />
          </button>

          <Link to="/audit-log" aria-label="Recent operator activity" className={iconButton}>
            <AdminIcon name="activity" className="h-4 w-4" />
          </Link>

          <button
            type="button"
            onClick={() => {
              setControlOpen((value) => !value);
              setMenuOpen(false);
              setQuickOpen(false);
            }}
            className={[iconButton, controlOpen ? 'bg-[var(--gray-100)] text-[var(--ink)]' : ''].join(' ')}
            aria-label="Open Control Center"
            aria-expanded={controlOpen}
          >
            <AdminIcon name="sliders" className="h-[15px] w-[15px]" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setMenuOpen((value) => !value);
                setQuickOpen(false);
                setControlOpen(false);
              }}
              aria-label="Account menu"
              aria-expanded={menuOpen}
              className="flex items-center rounded-full p-0.5 transition-shadow hover:ring-2 hover:ring-[var(--accent-ring)]"
            >
              <Avatar name={displayName} />
            </button>
            {menuOpen ? (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                <div className="fade-in absolute right-0 top-[calc(100%+7px)] z-50 w-[228px] overflow-hidden rounded-[10px] border border-[var(--gray-200)] bg-white shadow-[0_16px_40px_rgba(0,0,0,0.14)]">
                  <div className="border-b border-[var(--gray-100)] bg-[var(--gray-25)] px-3 py-2.5">
                    <p className="truncate text-[12px] font-semibold text-[var(--ink)]">{displayName}</p>
                    <p className="truncate text-[10.5px] text-[var(--gray-500)]">{secondaryLine}</p>
                    <span className="mt-1.5 inline-flex rounded-[4px] bg-white px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.06em] text-[var(--gray-500)] ring-1 ring-inset ring-[var(--gray-200)]">
                      {roleLabel}
                    </span>
                  </div>
                  <div className="p-1">
                    <Link
                      to="/settings"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[12px] text-[var(--gray-700)] hover:bg-[var(--gray-50)]"
                    >
                      <AdminIcon name="user" className="h-[13px] w-[13px]" /> Settings
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setControlOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[12px] text-[var(--gray-700)] hover:bg-[var(--gray-50)]"
                    >
                      <AdminIcon name="sliders" className="h-[13px] w-[13px]" /> Control Center
                    </button>
                    <Link
                      to="/audit-log"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[12px] text-[var(--gray-700)] hover:bg-[var(--gray-50)]"
                    >
                      <AdminIcon name="shieldCheck" className="h-[13px] w-[13px]" /> Audit trail
                    </Link>
                    <div className="my-1 border-t border-[var(--gray-100)]" />
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[12px] text-[#d70015] hover:bg-red-50"
                    >
                      <AdminIcon name="logout" className="h-[13px] w-[13px]" /> Sign out
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </header>

        <main
          id="workspace-main"
          className="ws-content min-h-0 flex-1 overflow-y-auto overscroll-contain"
          aria-label="Workspace content"
        >
          <div
            className={[
              'mx-auto w-full max-w-[1440px]',
              compact ? 'px-4 py-4 sm:px-5' : 'px-4 py-5 sm:px-6 sm:py-6',
            ].join(' ')}
          >
            <Outlet />
          </div>
        </main>

        {preferences.showStatusBar ? (
          <footer
            className={[
              'flex shrink-0 items-center justify-between gap-3 border-t border-[var(--gray-150)] bg-[#fafafa] px-3 text-[10px] text-[var(--gray-500)]',
              compact ? 'h-[24px]' : 'h-[28px]',
            ].join(' ')}
            aria-label="Workspace status"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <span className={['h-1.5 w-1.5 shrink-0 rounded-full', online ? 'bg-emerald-500' : 'bg-amber-500'].join(' ')} />
              <span className="truncate font-medium text-[var(--gray-600)]">
                {online ? 'Workspace ready' : 'Offline — changes may not save'}
              </span>
              {online ? (
                <AdminIcon name="wifi" className="hidden h-[10px] w-[10px] text-[var(--gray-400)] sm:block" />
              ) : (
                <AdminIcon name="wifiOff" className="h-[10px] w-[10px] text-amber-600" />
              )}
            </div>

            <div className="hidden items-center gap-3 md:flex">
              <span className="flex items-center gap-1">
                <AdminIcon name="shieldCheck" className="h-[10px] w-[10px]" /> {roleLabel}
              </span>
              <span className="flex items-center gap-1">
                <AdminIcon name="lock" className="h-[10px] w-[10px]" /> Secure session
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <span className="tabular-nums text-[var(--gray-600)]" title="Local time">
                {clock || '--:--'}
              </span>
              <span className="hidden items-center gap-0.5 lg:flex">
                <kbd className="rounded border border-[var(--gray-200)] bg-white px-1 text-[9px] text-[var(--gray-500)]">⌘</kbd>
                <kbd className="rounded border border-[var(--gray-200)] bg-white px-1 text-[9px] text-[var(--gray-500)]">K</kbd>
              </span>
            </div>
          </footer>
        ) : null}
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="ws-bottom-nav" aria-label="Mobile workspace navigation">
        {mobileNav.map((entry) => (
          <div key={entry.href} className="ws-bottom-nav__cell">
            <Link
              to={entry.href}
              className={['ws-bottom-nav__item', entry.active ? 'is-active' : ''].join(' ')}
              aria-current={entry.active ? 'page' : undefined}
            >
              <span className="ws-bottom-nav__icon-wrap">
                <AdminIcon name={entry.icon} className="h-[19px] w-[19px]" />
              </span>
              <span className="ws-bottom-nav__label">{entry.label}</span>
            </Link>
          </div>
        ))}
      </nav>

      {paletteOpen ? <CommandPalette onClose={() => setPaletteOpen(false)} /> : null}

      {controlOpen ? (
        <ControlCenter
          onClose={() => setControlOpen(false)}
          onOpenPalette={() => setPaletteOpen(true)}
          onLogout={handleLogout}
        />
      ) : null}
    </div>
  );
}
