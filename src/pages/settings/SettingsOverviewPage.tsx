// Developed by Builtify.

import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '@vomp/sdk';

import { AdminIcon, AdminPanel } from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { useAuthStore } from '@/lib/auth-store';
import { SettingsStatusCard } from './components/SettingsStatusCard';
import { settingsNavItems } from './settings-config';
import { hydrateSettings } from './settings-helpers';

export function SettingsOverviewPage(): JSX.Element {
  const user = useAuthStore((state) => state.user);
  const settingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => api.adminSettings(),
  });
  const envStatusQuery = useQuery({
    queryKey: ['admin', 'settings', 'env-status'],
    queryFn: () => api.adminSettingsEnvStatus(),
    staleTime: 60_000,
  });

  if (settingsQuery.isLoading || envStatusQuery.isLoading) {
    return <LogoLoader label="Loading settings overview…" className="py-16" />;
  }

  const values = hydrateSettings(
    Object.fromEntries((settingsQuery.data?.items ?? []).map((item) => [item.key, item.value])),
  );
  const cards = settingsNavItems.filter((item) => item.key !== 'overview');

  return (
    <div className="space-y-6">
      <div>
        <p className="admin-section-title">Overview</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Choose a settings area</h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-500">
          Each section saves only its own keys. Footer city ordering, office cards, and campaign links keep their dedicated actions.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {cards.map((card) => {
          if (card.key === 'website') {
            return (
              <SettingsStatusCard
                key={card.key}
                title={card.title}
                description={card.description}
                to={card.to}
                icon={card.icon}
                statusLabel={values.homeOwnerSectionVisible ? 'Owner section visible' : 'Owner section hidden'}
                statusTone={values.homeOwnerSectionVisible ? 'success' : 'warning'}
              />
            );
          }

          if (card.key === 'reels') {
            return (
              <SettingsStatusCard
                key={card.key}
                title={card.title}
                description={card.description}
                to={card.to}
                icon={card.icon}
                statusLabel={values.reelsSectionVisible ? 'Reels section visible' : 'Reels section hidden'}
                statusTone={values.reelsSectionVisible ? 'success' : 'warning'}
              />
            );
          }

          if (card.key === 'campaign-urls') {
            const configuredCampaignUrls = [
              values.campaignInstagramUrl,
              values.campaignFacebookUrl,
              values.campaignGoogleAdsUrl,
              values.campaignYoutubeUrl,
              values.campaignLinkedinUrl,
            ].filter((value) => value.trim().length > 0).length;
            return (
              <SettingsStatusCard
                key={card.key}
                title={card.title}
                description={card.description}
                to={card.to}
                icon={card.icon}
                statusLabel={
                  configuredCampaignUrls > 0
                    ? `${configuredCampaignUrls} of 5 platform URLs set`
                    : 'No campaign URLs configured'
                }
                statusTone={configuredCampaignUrls > 0 ? 'success' : 'warning'}
              />
            );
          }

          if (card.key === 'api-source') {
            const configuredApiBase = values.apiBaseUrl.trim().replace(/\/+$/, '');
            const statusLabel = configuredApiBase
              ? configuredApiBase.replace(/^https?:\/\//, '')
              : 'New VOMP API (default)';
            return (
              <SettingsStatusCard
                key={card.key}
                title={card.title}
                description={card.description}
                to={card.to}
                icon={card.icon}
                statusLabel={statusLabel}
                statusTone={configuredApiBase ? 'info' : 'success'}
              />
            );
          }

          if (card.key === 'contact') {
            const contactReady = Boolean(values.supportPhone || values.supportEmail || values.enquiryTeamWhatsApp);
            return (
              <SettingsStatusCard
                key={card.key}
                title={card.title}
                description={card.description}
                to={card.to}
                icon={card.icon}
                statusLabel={contactReady ? 'Contact details configured' : 'Review contact details'}
                statusTone={contactReady ? 'success' : 'warning'}
              />
            );
          }

          if (card.key === 'tracking') {
            const enabled = [values.metaPixelEnabled, values.ga4Enabled, values.gtmEnabled].filter(Boolean).length;
            return (
              <SettingsStatusCard
                key={card.key}
                title={card.title}
                description={card.description}
                to={card.to}
                icon={card.icon}
                statusLabel={enabled > 0 ? `${enabled} tracking runtimes enabled` : 'Tracking runtimes disabled'}
                statusTone={enabled > 0 ? 'success' : 'warning'}
              />
            );
          }

          if (card.key === 'operations') {
            const statusLabel = !values.leadCaptureEnabled
              ? 'Lead capture paused'
              : values.enquiryEmailsEnabled
                ? 'Lead capture live, emails on'
                : 'Lead capture live, emails off';
            return (
              <SettingsStatusCard
                key={card.key}
                title={card.title}
                description={card.description}
                to={card.to}
                icon={card.icon}
                statusLabel={statusLabel}
                statusTone={values.leadCaptureEnabled && values.enquiryEmailsEnabled ? 'success' : 'warning'}
              />
            );
          }

          return (
            <SettingsStatusCard
              key={card.key}
              title={card.title}
              description={card.description}
              to={card.to}
              icon={card.icon}
            />
          );
        })}
      </div>

      {user?.role === 'SUPER_ADMIN' ? (
        <AdminPanel title="Super admin tools" eyebrow="Controlled access">
          <p className="max-w-3xl text-sm leading-6 text-slate-500">
            Use the guarded SQL runner only for controlled maintenance work that cannot be completed through the normal admin flows.
          </p>
          <Link to="/settings/sql-runner" className="admin-btn-secondary mt-4 inline-flex">
            <AdminIcon name="alert" className="h-4 w-4" />
            Open SQL runner
          </Link>
        </AdminPanel>
      ) : null}
    </div>
  );
}
