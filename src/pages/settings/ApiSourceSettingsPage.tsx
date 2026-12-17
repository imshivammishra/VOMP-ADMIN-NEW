// Developed by Builtify.

import { useEffect, useState } from 'react';

import { AdminField, AdminFormSection, AdminIcon } from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { SettingsSaveBar } from './components/SettingsSaveBar';
import { LEGACY_WEB_API_BASE_URL } from './settings-config';
import { SETTINGS_SECTION_KEYS, settingControlClass } from './settings-helpers';
import { useSettingsSectionForm } from './use-settings-section-form';

type ApiSourceMode = 'default' | 'legacy' | 'custom';

function normalizeForMode(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

function modeForValue(value: string): ApiSourceMode {
  const normalized = normalizeForMode(value);
  if (!normalized) return 'default';
  if (normalized === LEGACY_WEB_API_BASE_URL) return 'legacy';
  return 'custom';
}

function optionClass(selected: boolean): string {
  return [
    'flex cursor-pointer items-start gap-3 rounded-[10px] border px-4 py-3.5 text-sm transition',
    selected
      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-slate-900'
      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300',
  ].join(' ');
}

export function ApiSourceSettingsPage(): JSX.Element {
  const { settingsQuery, current, errors, dirty, saving, setCurrent, clearErrors, discard, save } =
    useSettingsSectionForm({
      keys: SETTINGS_SECTION_KEYS.apiSource,
      successTitle: 'API source settings saved',
    });
  const [mode, setMode] = useState<ApiSourceMode>('default');

  useEffect(() => {
    if (!dirty) {
      setMode(modeForValue(current.apiBaseUrl));
    }
  }, [current.apiBaseUrl, dirty]);

  if (settingsQuery.isLoading) {
    return <LogoLoader label="Loading API source settings…" className="py-16" />;
  }

  const selectMode = (next: ApiSourceMode): void => {
    setMode(next);
    clearErrors('website.apiBaseUrl');
    setCurrent((state) => ({
      ...state,
      apiBaseUrl:
        next === 'default'
          ? ''
          : next === 'legacy'
            ? LEGACY_WEB_API_BASE_URL
            : modeForValue(state.apiBaseUrl) === 'custom'
              ? state.apiBaseUrl
              : 'https://',
    }));
  };

  const customValue =
    mode === 'custom' && normalizeForMode(current.apiBaseUrl) !== LEGACY_WEB_API_BASE_URL
      ? current.apiBaseUrl
      : '';

  return (
    <div className="space-y-6">
      <div>
        <p className="admin-section-title">API Source</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Public website API source</h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-500">
          Choose which VOMP API the public website reads venues, destinations, venue details, location
          cities, filters, settings and enquiry forms from. The website resolves this setting at runtime
          and takes effect within a few seconds without a rebuild or redeploy.
        </p>
      </div>

      <AdminFormSection
        eyebrow="Public website"
        title="Active API origin"
        description="The website server reads this choice from /api/v1/public/web-config and proxies all /api/v1/* traffic to the selected origin."
      >
        <div className="space-y-3" role="radiogroup" aria-label="Website API source">
          <label className={optionClass(mode === 'default')}>
            <input
              type="radio"
              name="website-api-source"
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              data-field-path="website.apiBaseUrl"
              checked={mode === 'default'}
              onChange={() => selectMode('default')}
            />
            <span>
              <span className="block font-semibold">New VOMP API (default)</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
                Use this new VOMP API for every public website request. Recommended.
              </span>
            </span>
          </label>

          <label className={optionClass(mode === 'legacy')}>
            <input
              type="radio"
              name="website-api-source"
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              checked={mode === 'legacy'}
              onChange={() => selectMode('legacy')}
            />
            <span>
              <span className="block font-semibold">Legacy API</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
                Fall back to the existing production API at {LEGACY_WEB_API_BASE_URL}.
              </span>
            </span>
          </label>

          <label className={optionClass(mode === 'custom')}>
            <input
              type="radio"
              name="website-api-source"
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              checked={mode === 'custom'}
              onChange={() => selectMode('custom')}
            />
            <span>
              <span className="block font-semibold">Custom API origin</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
                Point the website at another VOMP-compatible API, for example a staging or pre-production
                deployment.
              </span>
            </span>
          </label>
        </div>

        {mode === 'custom' ? (
          <AdminField
            label="Custom API origin"
            error={errors['website.apiBaseUrl']}
            hint="Use a full http:// or https:// origin with no path, query, or credentials, for example https://api.example.com."
          >
            <input
              className={settingControlClass('admin-input', Boolean(errors['website.apiBaseUrl']))}
              data-field-path="website.apiBaseUrl"
              aria-invalid={errors['website.apiBaseUrl'] ? 'true' : 'false'}
              value={customValue}
              placeholder="https://api.example.com"
              onChange={(event) => {
                clearErrors('website.apiBaseUrl');
                setCurrent((state) => ({ ...state, apiBaseUrl: event.target.value }));
              }}
            />
          </AdminField>
        ) : null}
      </AdminFormSection>

      <div className="rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-600">
        <div className="flex items-start gap-3">
          <AdminIcon name="globe" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
          <p>
            {mode === 'default'
              ? 'The website is configured to use the new VOMP API.'
              : mode === 'legacy'
                ? `The website is configured to use the legacy API at ${LEGACY_WEB_API_BASE_URL}.`
                : 'The website is configured to use a custom API origin. Make sure it exposes the same /api/v1 public endpoints.'}{' '}
            Settings, tracking IDs and support contacts shown on the website also come from the selected
            API.
          </p>
        </div>
      </div>

      <SettingsSaveBar dirty={dirty} saving={saving} onDiscard={discard} onSave={save} />
    </div>
  );
}
