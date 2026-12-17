// Developed by Builtify.

import { useCallback, useEffect, useState } from 'react';

/* ─────────────────────────────────────────────────────────────────────────────
   Workspace preferences — stored in this browser only.
   Mirrors the Builtify Workspace desktop chrome: density, motion, status bar,
   quick create, collapsed navigation and clock format.
   ───────────────────────────────────────────────────────────────────────────── */

export type Density = 'comfortable' | 'compact';

export interface WorkspacePreferences {
  density: Density;
  reduceMotion: boolean;
  showStatusBar: boolean;
  notificationBadges: boolean;
  quickCreate: boolean;
  sidebarCollapsed: boolean;
  clock24h: boolean;
}

export const DEFAULT_PREFERENCES: WorkspacePreferences = {
  density: 'comfortable',
  reduceMotion: false,
  showStatusBar: true,
  notificationBadges: true,
  quickCreate: true,
  sidebarCollapsed: false,
  clock24h: false,
};

const STORAGE_KEY = 'vomp:workspace-preferences';
const CHANGE_EVENT = 'vomp:preferences-changed';

function normalise(raw: unknown): WorkspacePreferences {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    density: value.density === 'compact' ? 'compact' : 'comfortable',
    reduceMotion: typeof value.reduceMotion === 'boolean' ? value.reduceMotion : DEFAULT_PREFERENCES.reduceMotion,
    showStatusBar: typeof value.showStatusBar === 'boolean' ? value.showStatusBar : DEFAULT_PREFERENCES.showStatusBar,
    notificationBadges:
      typeof value.notificationBadges === 'boolean' ? value.notificationBadges : DEFAULT_PREFERENCES.notificationBadges,
    quickCreate: typeof value.quickCreate === 'boolean' ? value.quickCreate : DEFAULT_PREFERENCES.quickCreate,
    sidebarCollapsed:
      typeof value.sidebarCollapsed === 'boolean' ? value.sidebarCollapsed : DEFAULT_PREFERENCES.sidebarCollapsed,
    clock24h: typeof value.clock24h === 'boolean' ? value.clock24h : DEFAULT_PREFERENCES.clock24h,
  };
}

export function readPreferences(): WorkspacePreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored ? normalise(JSON.parse(stored)) : DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function applyPreferences(preferences: WorkspacePreferences) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.density = preferences.density;
  root.dataset.reduceMotion = String(preferences.reduceMotion);
  root.style.setProperty('color-scheme', 'light');
}

export function writePreferences(preferences: WorkspacePreferences) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    /* private browsing — preferences still apply for this session */
  }
  applyPreferences(preferences);
  window.dispatchEvent(new CustomEvent<WorkspacePreferences>(CHANGE_EVENT, { detail: preferences }));
}

export function useWorkspacePreferences() {
  const [preferences, setPreferences] = useState<WorkspacePreferences>(DEFAULT_PREFERENCES);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const current = readPreferences();
    setPreferences(current);
    applyPreferences(current);
    setMounted(true);

    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<WorkspacePreferences>).detail;
      setPreferences(detail ? normalise(detail) : readPreferences());
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setPreferences(readPreferences());
    };

    window.addEventListener(CHANGE_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = useCallback((patch: Partial<WorkspacePreferences>) => {
    setPreferences((previous) => {
      const next = normalise({ ...previous, ...patch });
      writePreferences(next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    writePreferences(DEFAULT_PREFERENCES);
    setPreferences(DEFAULT_PREFERENCES);
  }, []);

  return { preferences, mounted, update, reset };
}

/** Applies stored preferences before the workspace chrome renders. */
export function WorkspacePreferencesBoot(): null {
  useEffect(() => {
    const apply = () => applyPreferences(readPreferences());
    apply();
    const onChange = () => apply();
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) apply();
    };
    window.addEventListener(CHANGE_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return null;
}
