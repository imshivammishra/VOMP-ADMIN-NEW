// Developed by Builtify.

import { AdminFormSection, AdminIcon } from '@/components/admin';

import { WEBSITE_API_BASE_URL } from './settings-config';

export function ApiSourceSettingsPage(): JSX.Element {
  return (
    <div className="space-y-6">
      <div>
        <p className="admin-section-title">API Source</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Public website API source</h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-500">
          The public website reads venues, destinations, venue details, location cities, filters,
          settings, reels and enquiry forms from the new VOMP API. This origin is fixed so the website
          always talks to the same API.
        </p>
      </div>

      <AdminFormSection
        eyebrow="Public website"
        title="Active API origin"
        description="The website server resolves this origin at runtime and proxies every /api/v1/* request to it."
      >
        <div className="flex items-start gap-3 rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3.5">
          <AdminIcon name="globe" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
          <div>
            <p className="text-sm font-semibold text-slate-900">{WEBSITE_API_BASE_URL}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              New VOMP API — the only public API origin used by the website.
            </p>
          </div>
        </div>
      </AdminFormSection>

      <div className="rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-600">
        <div className="flex items-start gap-3">
          <AdminIcon name="globe" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
          <p>
            Website settings, tracking IDs, support contacts, footer offices and popular cities,
            homepage copy and enquiry forms all come from {WEBSITE_API_BASE_URL}. Manage that content
            from the settings sections on the left.
          </p>
        </div>
      </div>
    </div>
  );
}
