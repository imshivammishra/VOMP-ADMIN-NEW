// Developed by Builtify.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@vomp/sdk';
import type { AdminCampaignLinkCreate } from '@vomp/types';
import { useEffect, useRef, useState } from 'react';

import {
  AdminField,
  AdminIcon,
  AdminPanel,
  AdminStatusBadge,
  SearchableLocationField,
  type SearchableLocationOption,
} from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';

type CampaignBuilderState = AdminCampaignLinkCreate;

const DEFAULT_CAMPAIGN_BUILDER: CampaignBuilderState = {
  popup: 'lead',
  utmSource: 'instagram',
  utmMedium: 'paid_social',
  utmCampaign: '',
  landingPage: 'home',
};

export function CampaignLinksSettingsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [campaignBuilder, setCampaignBuilder] = useState<CampaignBuilderState>(
    DEFAULT_CAMPAIGN_BUILDER,
  );
  const [campaignCitySearch, setCampaignCitySearch] = useState('');
  const [copiedCampaignId, setCopiedCampaignId] = useState<string | null>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const campaignLinksQuery = useQuery({
    queryKey: ['admin', 'settings', 'campaign-links'],
    queryFn: () => api.adminCampaignLinks(),
  });

  const activeCitiesQuery = useQuery({
    queryKey: ['admin', 'settings', 'campaign-link-cities', campaignCitySearch],
    queryFn: () =>
      api.adminListLocationCities({
        q: campaignCitySearch.trim() || undefined,
        page: 1,
        pageSize: 30,
        status: 'ACTIVE',
      }),
  });

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    };
  }, []);

  const createCampaignLinkMutation = useMutation({
    mutationFn: (body: CampaignBuilderState) => api.createAdminCampaignLink(body),
    onSuccess: async () => {
      setCampaignBuilder((current) => ({ ...current, utmCampaign: '' }));
      await queryClient.invalidateQueries({ queryKey: ['admin', 'settings', 'campaign-links'] });
      toast({ tone: 'success', title: 'Campaign link saved' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not create campaign link',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const toggleCampaignLinkMutation = useMutation({
    mutationFn: (input: { id: string; isActive: boolean }) =>
      api.updateAdminCampaignLinkActivation(input.id, { isActive: input.isActive }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'settings', 'campaign-links'] });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not update campaign link',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  if (campaignLinksQuery.isLoading || activeCitiesQuery.isLoading) {
    return <LogoLoader label="Loading campaign links…" className="py-16" />;
  }

  const campaignCityOptions = activeCitiesQuery.data?.items ?? [];
  const selectedCampaignCity = campaignCityOptions.find((item) => item.id === campaignBuilder.cityId);
  const campaignPreview = buildCampaignPreview({
    popup: campaignBuilder.popup,
    utmSource: campaignBuilder.utmSource,
    utmMedium: campaignBuilder.utmMedium,
    utmCampaign: campaignBuilder.utmCampaign,
    cityName: selectedCampaignCity?.name ?? null,
    landingPage: campaignBuilder.landingPage ?? 'home',
    venueSlug: campaignBuilder.venueSlug ?? null,
  });
  const campaignLinks = campaignLinksQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <p className="admin-section-title">Campaign Links</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Ad landing-link builder</h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-500">
          Build campaign links with popup selection, UTM fields, landing choices, and city overrides, then review and activate saved links separately.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <AdminPanel title="Create campaign link" eyebrow="Builder">
          <div className="grid gap-5 md:grid-cols-2">
            <AdminField label="Popup type" required>
              <select
                className="admin-select"
                value={campaignBuilder.popup}
                onChange={(event) =>
                  setCampaignBuilder((current) => ({
                    ...current,
                    popup: event.target.value as CampaignBuilderState['popup'],
                  }))
                }
              >
                <option value="lead">Lead form</option>
                <option value="shortlist">Shortlist popup</option>
                <option value="contact">Contact popup</option>
              </select>
            </AdminField>
            <AdminField label="Platform" required>
              <select
                className="admin-select"
                value={campaignBuilder.utmSource}
                onChange={(event) =>
                  setCampaignBuilder((current) => ({
                    ...current,
                    utmSource: event.target.value as CampaignBuilderState['utmSource'],
                  }))
                }
              >
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="google_ads">Google Ads</option>
                <option value="youtube">YouTube</option>
                <option value="linkedin">LinkedIn</option>
              </select>
            </AdminField>
            <AdminField label="UTM medium" required>
              <select
                className="admin-select"
                value={campaignBuilder.utmMedium}
                onChange={(event) =>
                  setCampaignBuilder((current) => ({
                    ...current,
                    utmMedium: event.target.value as CampaignBuilderState['utmMedium'],
                  }))
                }
              >
                <option value="paid_social">paid_social</option>
                <option value="paid_search">paid_search</option>
                <option value="video_ads">video_ads</option>
                <option value="display_ads">display_ads</option>
              </select>
            </AdminField>
            <AdminField
              label="Landing page"
              required
              hint="Price Beat Challenge has its own form, so popup is skipped there."
            >
              <select
                className="admin-select"
                value={campaignBuilder.landingPage ?? 'home'}
                onChange={(event) =>
                  setCampaignBuilder((current) => ({
                    ...current,
                    landingPage: event.target.value as CampaignBuilderState['landingPage'],
                    venueSlug: event.target.value === 'venue_detail' ? current.venueSlug : undefined,
                  }))
                }
              >
                <option value="home">Home page ( / )</option>
                <option value="venues">Venues list ( /venues )</option>
                <option value="price_beat">Price Beat Challenge ( /price-beat-challenge )</option>
                <option value="venue_detail">Specific venue ( /venue/[slug] )</option>
              </select>
            </AdminField>

            {campaignBuilder.landingPage === 'venue_detail' ? (
              <AdminField
                label="Venue slug"
                hint="URL-safe slug of the venue. Example: jai-mahal-palace-jaipur"
                className="md:col-span-2"
              >
                <input
                  className="admin-input"
                  value={campaignBuilder.venueSlug ?? ''}
                  onChange={(event) =>
                    setCampaignBuilder((current) => ({
                      ...current,
                      venueSlug: event.target.value.trim() || undefined,
                    }))
                  }
                  placeholder="jai-mahal-palace-jaipur"
                />
              </AdminField>
            ) : null}

            {campaignBuilder.landingPage !== 'price_beat' && campaignBuilder.landingPage !== 'venue_detail' ? (
              <AdminField
                label="Landing city override"
                className="md:col-span-2"
                hint="Optional. Leave blank to keep the landing page city-neutral."
              >
                <div className="space-y-3">
                  <SearchableLocationField
                    value={campaignCitySearch}
                    onValueChange={setCampaignCitySearch}
                    options={campaignCityOptions as SearchableLocationOption[]}
                    onSelect={(option) => {
                      setCampaignCitySearch(option.name);
                      setCampaignBuilder((current) => ({ ...current, cityId: option.id }));
                    }}
                    placeholder="Search Jaipur, Udaipur, Nakoda…"
                    emptyMessage="No city found"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    {selectedCampaignCity ? (
                      <div className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                        Selected: {selectedCampaignCity.name}
                      </div>
                    ) : (
                      <div className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">
                        No city override
                      </div>
                    )}
                    {campaignBuilder.cityId ? (
                      <button
                        type="button"
                        className="admin-soft-pill"
                        onClick={() => {
                          setCampaignCitySearch('');
                          setCampaignBuilder((current) => ({ ...current, cityId: undefined }));
                        }}
                      >
                        <AdminIcon name="close" className="h-4 w-4" />
                        Clear
                      </button>
                    ) : null}
                  </div>
                </div>
              </AdminField>
            ) : null}

            <AdminField
              label="Campaign name"
              required
              className="md:col-span-2"
              hint="This fills utm_campaign. Example: insta_jaipur_monsoon_weddings."
            >
              <input
                className="admin-input"
                value={campaignBuilder.utmCampaign}
                onChange={(event) =>
                  setCampaignBuilder((current) => ({ ...current, utmCampaign: event.target.value }))
                }
                placeholder="insta_jaipur_monsoon_weddings"
              />
            </AdminField>

            <div className="md:col-span-2 rounded-[12px] border border-slate-200 bg-slate-50/90 p-4">
              <p className="admin-section-title">Preview</p>
              <p className="mt-3 break-all rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
                {campaignPreview}
              </p>
              <p className="mt-3 text-xs leading-5 text-slate-500">
                Saved links automatically include a unique tracking id so campaign enquiries can be separated inside admin.
              </p>
            </div>

            <div className="md:col-span-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="admin-btn-primary"
                disabled={!campaignBuilder.utmCampaign.trim() || createCampaignLinkMutation.isPending}
                onClick={() =>
                  createCampaignLinkMutation.mutate({
                    ...campaignBuilder,
                    utmCampaign: campaignBuilder.utmCampaign.trim(),
                  })
                }
              >
                <AdminIcon name="checkCircle" className="h-4 w-4" />
                {createCampaignLinkMutation.isPending ? 'Saving link…' : 'Create link'}
              </button>
              <span className="text-sm text-slate-500">{campaignLinks.length} saved links</span>
            </div>
          </div>
        </AdminPanel>

        <AdminPanel title="Saved campaign links" eyebrow="Existing links">
          {campaignLinks.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-500">
              No campaign links saved yet.
            </div>
          ) : (
            <div className="space-y-3">
              {campaignLinks.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[12px] border border-slate-200 bg-white p-4 shadow-[0_18px_40px_-32px_rgba(15,23,42,0.35)]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <AdminStatusBadge
                      label={item.isActive ? 'Active' : 'Inactive'}
                      tone={item.isActive ? 'success' : 'warning'}
                    />
                    <span className="text-sm font-semibold text-slate-900">
                      {item.utmSource.replace(/_/g, ' ')} · {item.utmCampaign}
                    </span>
                    {item.cityName ? (
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                        {item.cityName}
                      </span>
                    ) : null}
                    <span className="ml-auto text-xs text-slate-500">Created {formatSettingsDate(item.createdAt)}</span>
                  </div>
                  <p className="mt-3 break-all text-sm leading-6 text-slate-600">{item.url}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={`relative transition-all duration-300 ${
                        copiedCampaignId === item.id ? 'admin-btn-primary' : 'admin-btn-secondary'
                      }`}
                      onClick={() => {
                        if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
                        navigator.clipboard?.writeText(item.url).then(
                          () => {
                            setCopiedCampaignId(item.id);
                            copyTimeoutRef.current = setTimeout(() => setCopiedCampaignId(null), 2000);
                          },
                          () => {
                            // clipboard unavailable or permission denied — fail silently
                          },
                        );
                      }}
                    >
                      <span
                        aria-hidden={copiedCampaignId !== item.id}
                        className={`transition-opacity duration-300 ${
                          copiedCampaignId === item.id ? 'opacity-100' : 'absolute opacity-0'
                        }`}
                      >
                        ✓ Copied!
                      </span>
                      <span
                        aria-hidden={copiedCampaignId === item.id}
                        className={`transition-opacity duration-300 ${
                          copiedCampaignId === item.id ? 'absolute opacity-0' : 'opacity-100'
                        }`}
                      >
                        Copy URL
                      </span>
                    </button>
                    <button
                      type="button"
                      className="admin-btn-secondary"
                      disabled={toggleCampaignLinkMutation.isPending}
                      onClick={() =>
                        toggleCampaignLinkMutation.mutate({ id: item.id, isActive: !item.isActive })
                      }
                    >
                      {item.isActive ? 'Mark inactive' : 'Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminPanel>
      </div>
    </div>
  );
}

function buildCampaignPreview(input: {
  popup: CampaignBuilderState['popup'];
  utmSource: CampaignBuilderState['utmSource'];
  utmMedium: CampaignBuilderState['utmMedium'];
  utmCampaign: string;
  cityName: string | null;
  landingPage: string;
  venueSlug: string | null;
}): string {
  const base = import.meta.env.VITE_SITE_URL?.replace(/\/$/, '') ?? 'https://venueonmyplate.in';
  const pathMap: Record<string, string> = {
    home: '/',
    venues: '/venues',
    price_beat: '/price-beat-challenge',
    venue_detail: input.venueSlug ? `/venue/${input.venueSlug}` : '/venues',
  };
  const path = pathMap[input.landingPage] ?? '/';
  const url = new URL(base + path);

  if (input.landingPage !== 'price_beat') {
    url.searchParams.set('popup', input.popup);
  }
  url.searchParams.set('utm_source', input.utmSource);
  url.searchParams.set('utm_medium', input.utmMedium);
  url.searchParams.set('utm_campaign', input.utmCampaign.trim() || 'campaign_name');
  if (input.cityName && input.landingPage !== 'price_beat' && input.landingPage !== 'venue_detail') {
    url.searchParams.set('city', input.cityName);
  }
  return url.toString();
}

function formatSettingsDate(value: string): string {
  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}