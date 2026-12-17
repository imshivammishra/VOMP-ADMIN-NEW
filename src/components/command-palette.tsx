// Developed by Builtify.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@vomp/sdk';

import { AdminIcon, type AdminIconName } from '@/components/admin';
import { WORKSPACE_PAGES } from '@/lib/workspace-nav';

type PaletteItem = {
  key: string;
  icon: AdminIconName;
  title: string;
  sub: string;
  href: string;
  badge?: string;
};

function Kbd({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] border border-[var(--gray-200)] bg-white px-1 font-mono text-[9.5px] font-medium text-[var(--gray-500)] shadow-[0_1px_1px_rgba(0,0,0,0.03)]">
      {children}
    </kbd>
  );
}

export function CommandPalette({ onClose }: { onClose: () => void }): JSX.Element {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [venues, setVenues] = useState<Array<{ id: string; name: string; city?: string | null }>>([]);
  const [enquiries, setEnquiries] = useState<Array<{ id: string; name: string; mobile: string; status?: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      window.clearTimeout(timer);
    };
  }, [onClose]);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setVenues([]);
      setEnquiries([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      const [venueResult, enquiryResult] = await Promise.allSettled([
        api.adminListVenues({ q: query, page: 1, pageSize: 5 }),
        api.adminListEnquiries({ q: query, page: 1, pageSize: 5 }),
      ]);
      if (cancelled) return;
      if (venueResult.status === 'fulfilled') {
        setVenues((venueResult.value.items ?? []).map((item) => ({ id: item.id, name: item.name, city: item.city ?? null })));
      } else {
        setVenues([]);
      }
      if (enquiryResult.status === 'fulfilled') {
        setEnquiries(
          (enquiryResult.value.items ?? []).map((item) => ({
            id: item.id,
            name: item.name,
            mobile: item.mobile,
            status: item.status,
          })),
        );
      } else {
        setEnquiries([]);
      }
      setLoading(false);
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [q]);

  const flat = useMemo<PaletteItem[]>(() => {
    const query = q.trim().toLowerCase();
    const pages: PaletteItem[] = WORKSPACE_PAGES.filter(
      (page) => !query || page.keywords.includes(query) || page.label.toLowerCase().includes(query),
    )
      .slice(0, query ? 8 : 12)
      .map((page) => ({
        key: `page-${page.href}`,
        icon: page.icon,
        title: page.label,
        sub: page.section,
        href: page.href,
      }));

    const venueItems: PaletteItem[] = venues.map((venue) => ({
      key: `venue-${venue.id}`,
      icon: 'venue',
      title: venue.name,
      sub: venue.city ? `Venue · ${venue.city}` : 'Venue',
      href: `/venues/${venue.id}`,
    }));

    const enquiryItems: PaletteItem[] = enquiries.map((enquiry) => ({
      key: `enquiry-${enquiry.id}`,
      icon: 'enquiry',
      title: enquiry.name,
      sub: `Enquiry · ${enquiry.mobile}`,
      href: `/enquiries/${enquiry.id}`,
      badge: enquiry.status,
    }));

    return [...pages, ...venueItems, ...enquiryItems];
  }, [q, venues, enquiries]);

  useEffect(() => {
    setCursor(0);
  }, [q, venues.length, enquiries.length]);

  function go(href: string) {
    onClose();
    navigate(href);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setCursor((value) => Math.min(Math.max(0, flat.length - 1), value + 1));
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setCursor((value) => Math.max(0, value - 1));
      }
      if (event.key === 'Enter' && flat[cursor]) {
        event.preventDefault();
        go(flat[cursor].href);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flat, cursor, navigate]);

  const hasQuery = q.trim().length >= 2;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[14vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Search workspace"
    >
      <div className="absolute inset-0 bg-[var(--gray-900)]/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="fade-in relative w-full max-w-lg overflow-hidden rounded-[12px] border border-[var(--gray-200)] bg-white shadow-[0_24px_70px_rgba(0,0,0,0.22)]">
        <div className="flex items-center gap-2.5 border-b border-[var(--gray-150)] px-3.5 py-3">
          <AdminIcon name="search" className="h-[15px] w-[15px] shrink-0 text-[var(--gray-400)]" />
          <input
            ref={inputRef}
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search pages, venues, enquiries…"
            className="w-full bg-transparent text-[14px] text-[var(--ink)] outline-none placeholder:text-[var(--gray-400)]"
            aria-label="Search workspace"
          />
          <Kbd>esc</Kbd>
        </div>

        <div className="max-h-[48vh] overflow-y-auto p-1.5">
          {hasQuery && loading && flat.length === 0 ? (
            <p className="px-3 py-6 text-center text-[13px] text-[var(--gray-400)]">Searching…</p>
          ) : null}
          {!loading && flat.length === 0 ? (
            <p className="px-3 py-6 text-center text-[13px] text-[var(--gray-400)]">
              No results for &ldquo;{q}&rdquo;
            </p>
          ) : null}

          {flat.length > 0 ? (
            <>
              {!hasQuery ? (
                <p className="mb-1.5 px-2.5 pt-1.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-[var(--gray-400)]">
                  Jump to
                </p>
              ) : null}
              {flat.map((item, index) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => go(item.href)}
                  onMouseEnter={() => setCursor(index)}
                  className={[
                    'flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left transition-colors',
                    index === cursor ? 'bg-[var(--accent-soft)]' : '',
                  ].join(' ')}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[var(--gray-100)] text-[var(--gray-500)]">
                    <AdminIcon name={item.icon} className="h-[14px] w-[14px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-[var(--ink)]">{item.title}</span>
                    <span className="block truncate text-[11px] text-[var(--gray-400)]">{item.sub}</span>
                  </span>
                  {item.badge ? (
                    <span className="rounded-[5px] bg-[var(--gray-100)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--gray-600)]">
                      {item.badge}
                    </span>
                  ) : null}
                  <AdminIcon name="arrowRight" className="h-3 w-3 shrink-0 text-[var(--gray-300)]" />
                </button>
              ))}
            </>
          ) : null}

          {!hasQuery ? (
            <p className="px-2.5 pt-2 text-[11px] leading-relaxed text-[var(--gray-400)]">
              Type at least two characters to search venues and enquiries.
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-3 border-t border-[var(--gray-150)] px-3.5 py-2 text-[11px] text-[var(--gray-400)]">
          <span className="flex items-center gap-1">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> navigate
          </span>
          <span className="flex items-center gap-1">
            <Kbd>↵</Kbd> open
          </span>
        </div>
      </div>
    </div>
  );
}

export function SearchTrigger({ onOpen }: { onOpen: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="hidden h-8 w-[236px] items-center gap-2 rounded-[7px] border border-[var(--gray-200)] bg-[var(--gray-50)] px-2.5 text-[11.5px] text-[var(--gray-400)] transition-colors hover:border-[var(--gray-300)] hover:bg-white hover:text-[var(--gray-600)] md:flex"
      aria-label="Search the workspace"
    >
      <AdminIcon name="search" className="h-[13px] w-[13px]" />
      <span className="flex-1 text-left">Search workspace</span>
      <span className="flex items-center gap-0.5">
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </span>
    </button>
  );
}
