// Developed by Builtify.

import type { Dispatch, SetStateAction } from 'react';

import { useQuery } from '@tanstack/react-query';
import { api } from '@vomp/sdk';

import { AdminField, AdminIcon, AdminPanel } from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { SettingsSaveBar } from './components/SettingsSaveBar';
import {
  SETTINGS_SECTION_KEYS,
  settingControlClass,
  settingToggleClass,
  type SettingsFormState,
} from './settings-helpers';
import { useSettingsSectionForm } from './use-settings-section-form';

function updateTrackingField<K extends keyof SettingsFormState>(
  setCurrent: Dispatch<SetStateAction<SettingsFormState>>,
  key: K,
  value: SettingsFormState[K],
): void {
  setCurrent((state) => ({ ...state, [key]: value }));
}

export function TrackingSettingsPage(): JSX.Element {
  const { settingsQuery, current, errors, dirty, saving, setCurrent, clearErrors, discard, save } =
    useSettingsSectionForm({
      keys: SETTINGS_SECTION_KEYS.tracking,
      successTitle: 'Tracking settings saved',
    });
  const envStatusQuery = useQuery({
    queryKey: ['admin', 'settings', 'env-status'],
    queryFn: () => api.adminSettingsEnvStatus(),
    staleTime: 60_000,
  });

  if (settingsQuery.isLoading || envStatusQuery.isLoading) {
    return <LogoLoader label="Loading tracking settings…" className="py-16" />;
  }

  const envStatus = envStatusQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <p className="admin-section-title">Tracking & Analytics</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Analytics runtimes and event controls</h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-500">
          Keep integrations separated and avoid duplicate browser tags. Advanced identifiers and event toggles remain accessible without crowding the primary controls.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <AdminPanel title="Meta Pixel" eyebrow="Direct web runtime">
          <div className="space-y-4">
            <label className={settingToggleClass(Boolean(errors['tracking.metaPixel.enabled']))}>
              <input
                type="checkbox"
                className="admin-checkbox"
                data-field-path="tracking.metaPixel.enabled"
                aria-invalid={errors['tracking.metaPixel.enabled'] ? 'true' : 'false'}
                checked={current.metaPixelEnabled}
                onChange={(event) => {
                  clearErrors('tracking.metaPixel.enabled');
                  updateTrackingField(setCurrent, 'metaPixelEnabled', event.target.checked);
                }}
              />
              Enable Meta Pixel
            </label>
            <details className="rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3" open={current.metaPixelEnabled}>
              <summary className="cursor-pointer text-sm font-semibold text-slate-700">Advanced identifier</summary>
              <div className="mt-4">
                <AdminField
                  label="Meta Pixel ID"
                  error={errors['tracking.metaPixel.pixelId']}
                  hint="Numeric Pixel ID from Meta Events Manager"
                >
                  <input
                    className={settingControlClass('admin-input', Boolean(errors['tracking.metaPixel.pixelId']))}
                    data-field-path="tracking.metaPixel.pixelId"
                    aria-invalid={errors['tracking.metaPixel.pixelId'] ? 'true' : 'false'}
                    value={current.metaPixelId}
                    onChange={(event) => {
                      clearErrors('tracking.metaPixel.pixelId');
                      updateTrackingField(setCurrent, 'metaPixelId', event.target.value);
                    }}
                    placeholder="1498345655072454"
                  />
                </AdminField>
              </div>
            </details>
          </div>
        </AdminPanel>

        <AdminPanel title="Google Tag Manager" eyebrow="Tag container">
          <div className="space-y-4">
            <label className={settingToggleClass(Boolean(errors['tracking.gtm.enabled']))}>
              <input
                type="checkbox"
                className="admin-checkbox"
                data-field-path="tracking.gtm.enabled"
                aria-invalid={errors['tracking.gtm.enabled'] ? 'true' : 'false'}
                checked={current.gtmEnabled}
                onChange={(event) => {
                  clearErrors('tracking.gtm.enabled');
                  updateTrackingField(setCurrent, 'gtmEnabled', event.target.checked);
                }}
              />
              Enable GTM
            </label>
            <details className="rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3" open={current.gtmEnabled}>
              <summary className="cursor-pointer text-sm font-semibold text-slate-700">Advanced identifier</summary>
              <div className="mt-4">
                <AdminField
                  label="GTM container ID"
                  error={errors['tracking.gtm.containerId']}
                  hint="Format: GTM-XXXXXXX"
                >
                  <input
                    className={settingControlClass('admin-input', Boolean(errors['tracking.gtm.containerId']))}
                    data-field-path="tracking.gtm.containerId"
                    aria-invalid={errors['tracking.gtm.containerId'] ? 'true' : 'false'}
                    value={current.gtmContainerId}
                    onChange={(event) => {
                      clearErrors('tracking.gtm.containerId');
                      updateTrackingField(setCurrent, 'gtmContainerId', event.target.value);
                    }}
                    placeholder="GTM-NH54V32V"
                  />
                </AdminField>
              </div>
            </details>
          </div>
        </AdminPanel>

        <AdminPanel title="Google Analytics 4" eyebrow="Measurement runtime">
          <div className="space-y-4">
            <label className={settingToggleClass(Boolean(errors['tracking.ga4.enabled']))}>
              <input
                type="checkbox"
                className="admin-checkbox"
                data-field-path="tracking.ga4.enabled"
                aria-invalid={errors['tracking.ga4.enabled'] ? 'true' : 'false'}
                checked={current.ga4Enabled}
                onChange={(event) => {
                  clearErrors('tracking.ga4.enabled');
                  updateTrackingField(setCurrent, 'ga4Enabled', event.target.checked);
                }}
              />
              Enable GA4
            </label>
            <details className="rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3" open={current.ga4Enabled}>
              <summary className="cursor-pointer text-sm font-semibold text-slate-700">Advanced identifier</summary>
              <div className="mt-4">
                <AdminField
                  label="GA4 measurement ID"
                  error={errors['tracking.ga4.measurementId']}
                  hint="Format: G-XXXXXXXX"
                >
                  <input
                    className={settingControlClass('admin-input', Boolean(errors['tracking.ga4.measurementId']))}
                    data-field-path="tracking.ga4.measurementId"
                    aria-invalid={errors['tracking.ga4.measurementId'] ? 'true' : 'false'}
                    value={current.ga4MeasurementId}
                    onChange={(event) => {
                      clearErrors('tracking.ga4.measurementId');
                      updateTrackingField(setCurrent, 'ga4MeasurementId', event.target.value);
                    }}
                    placeholder="G-R19CBBBHST"
                  />
                </AdminField>
              </div>
            </details>
          </div>
        </AdminPanel>

        <AdminPanel title="Search Console" eyebrow="SEO verification">
          <AdminField
            label="Google site verification token"
            error={errors['seo.googleSiteVerification']}
            hint="Paste the token from the meta-tag verification method."
          >
            <input
              className={settingControlClass('admin-input', Boolean(errors['seo.googleSiteVerification']))}
              data-field-path="seo.googleSiteVerification"
              aria-invalid={errors['seo.googleSiteVerification'] ? 'true' : 'false'}
              value={current.googleSiteVerification}
              onChange={(event) => {
                clearErrors('seo.googleSiteVerification');
                updateTrackingField(setCurrent, 'googleSiteVerification', event.target.value);
              }}
            />
          </AdminField>
        </AdminPanel>
      </div>

      <AdminPanel title="Event tracking toggles" eyebrow="Progressive disclosure">
        <details className="rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3" open>
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">Configure event-level toggles</summary>
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            <label className={settingToggleClass(Boolean(errors['tracking.events.pageView']))}>
              <input
                type="checkbox"
                className="admin-checkbox"
                data-field-path="tracking.events.pageView"
                aria-invalid={errors['tracking.events.pageView'] ? 'true' : 'false'}
                checked={current.trackPageView}
                onChange={(event) => {
                  clearErrors('tracking.events.pageView');
                  updateTrackingField(setCurrent, 'trackPageView', event.target.checked);
                }}
              />
              Track PageView
            </label>
            <label className={settingToggleClass(Boolean(errors['tracking.events.lead']))}>
              <input
                type="checkbox"
                className="admin-checkbox"
                data-field-path="tracking.events.lead"
                aria-invalid={errors['tracking.events.lead'] ? 'true' : 'false'}
                checked={current.trackLead}
                onChange={(event) => {
                  clearErrors('tracking.events.lead');
                  updateTrackingField(setCurrent, 'trackLead', event.target.checked);
                }}
              />
              Track Lead / Enquiry
            </label>
            <label className={settingToggleClass(Boolean(errors['tracking.events.subscribe']))}>
              <input
                type="checkbox"
                className="admin-checkbox"
                data-field-path="tracking.events.subscribe"
                aria-invalid={errors['tracking.events.subscribe'] ? 'true' : 'false'}
                checked={current.trackSubscribe}
                onChange={(event) => {
                  clearErrors('tracking.events.subscribe');
                  updateTrackingField(setCurrent, 'trackSubscribe', event.target.checked);
                }}
              />
              Track Subscribe
            </label>
            <label className={settingToggleClass(Boolean(errors['tracking.events.venueView']))}>
              <input
                type="checkbox"
                className="admin-checkbox"
                data-field-path="tracking.events.venueView"
                aria-invalid={errors['tracking.events.venueView'] ? 'true' : 'false'}
                checked={current.trackVenueView}
                onChange={(event) => {
                  clearErrors('tracking.events.venueView');
                  updateTrackingField(setCurrent, 'trackVenueView', event.target.checked);
                }}
              />
              Track Venue View
            </label>
            <label className={`${settingToggleClass(Boolean(errors['tracking.events.search']))} lg:col-span-2`}>
              <input
                type="checkbox"
                className="admin-checkbox"
                data-field-path="tracking.events.search"
                aria-invalid={errors['tracking.events.search'] ? 'true' : 'false'}
                checked={current.trackSearch}
                onChange={(event) => {
                  clearErrors('tracking.events.search');
                  updateTrackingField(setCurrent, 'trackSearch', event.target.checked);
                }}
              />
              Track Search
            </label>
          </div>
        </details>
      </AdminPanel>

      <AdminPanel title="Environment readiness" eyebrow="Read-only status">
        <p className="text-sm leading-6 text-slate-500">
          Secret values are never shown here. This snapshot only reports whether the relevant runtime configuration is available on the current API host.
        </p>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          <EnvStatusRow label="Meta runtime toggle available" ok />
          <EnvStatusRow label="GTM runtime toggle available" ok />
          <EnvStatusRow label="GA4 runtime toggle available" ok />
          <EnvStatusRow label="MSG91 auth key" ok={envStatus?.messaging.msg91Configured ?? false} />
          <EnvStatusRow
            label="ZeptoMail send token"
            ok={envStatus?.messaging.zeptomailConfigured ?? false}
          />
          <EnvStatusRow label="Tracking IP salt" ok={envStatus?.tracking.ipSaltConfigured ?? false} />
          <EnvStatusRow label="Access-token secret" ok={envStatus?.auth.accessSecretConfigured ?? false} />
          <EnvStatusRow label="Refresh-token secret" ok={envStatus?.auth.refreshSecretConfigured ?? false} />
        </ul>
      </AdminPanel>

      <div className="rounded-[12px] border border-slate-200 bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-600">
        Do not add a second Meta Pixel tag through GTM. Keep public tracking limited to approved browser events only, and never send personal data into analytics events.
      </div>

      <SettingsSaveBar dirty={dirty} saving={saving} onDiscard={discard} onSave={save} />
    </div>
  );
}

function EnvStatusRow({ label, ok }: { label: string; ok: boolean }): JSX.Element {
  return (
    <li className="flex items-center gap-3 rounded-[10px] border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
      <AdminIcon name={ok ? 'checkCircle' : 'alert'} className={ok ? 'h-4 w-4 text-emerald-600' : 'h-4 w-4 text-rose-600'} />
      <span className="flex-1">{label}</span>
      <span className={`text-xs font-semibold ${ok ? 'text-emerald-700' : 'text-rose-700'}`}>
        {ok ? 'Configured' : 'Missing'}
      </span>
    </li>
  );
}
