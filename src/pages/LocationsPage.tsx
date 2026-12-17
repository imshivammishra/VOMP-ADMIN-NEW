// Developed by Builtify.

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdminLocationCity,
  AdminLocationCountry,
  AdminLocationLocality,
  AdminLocationState,
  LocationStatus,
} from '@vomp/types';
import { api } from '@vomp/sdk';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import {
  AdminEmptyState,
  AdminField,
  AdminFilterBar,
  AdminFilterField,
  AdminIcon,
  AdminModalShell,
  AdminPage,
  AdminPageHeader,
  AdminPagination,
  SearchableLocationField,
  type SearchableLocationOption,
  AdminStatusBadge,
  AdminTableCell,
  AdminTableHeadCell,
  AdminTableShell,
} from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';
import { uploadToPresignedUrl } from '@/lib/upload';
import {
  buildCountryFlagUploadRequest,
  resolveUploadedImagePreviewUrl,
} from './location-media';

type LocationTab = 'countries' | 'states' | 'cities' | 'localities';

type LocationModalState =
  | { kind: 'country'; item?: AdminLocationCountry }
  | { kind: 'state'; item?: AdminLocationState; defaultCountryId?: string }
  | { kind: 'city'; item?: AdminLocationCity; defaultCountryId?: string; defaultStateId?: string }
  | {
      kind: 'locality';
      item?: AdminLocationLocality;
      defaultCountryId?: string;
      defaultStateId?: string;
      defaultCityId?: string;
    };

const tabs: Array<{ id: LocationTab; label: string; eyebrow: string }> = [
  { id: 'countries', label: 'Countries', eyebrow: 'Country masters' },
  { id: 'states', label: 'States', eyebrow: 'State masters' },
  { id: 'cities', label: 'Cities', eyebrow: 'City masters' },
  { id: 'localities', label: 'Localities', eyebrow: 'Locality masters' },
];

const locationStatusSchema = z.enum(['ACTIVE', 'ARCHIVED']);

const countryFormSchema = z.object({
  code: z.string().trim().min(2).max(12),
  name: z.string().trim().min(2).max(120),
  flagMediaId: z.string().uuid().nullable().optional(),
  status: locationStatusSchema,
});

const stateFormSchema = z.object({
  countryId: z.string().uuid('Select a country'),
  code: z.string().trim().max(12).optional(),
  name: z.string().trim().min(2).max(120),
  status: locationStatusSchema,
});

const cityFormSchema = z.object({
  countryId: z.string().uuid('Select a country'),
  stateId: z.string().uuid('Select a state'),
  name: z.string().trim().min(2).max(120),
  status: locationStatusSchema,
});

const localityFormSchema = z.object({
  countryId: z.string().uuid('Select a country'),
  stateId: z.string().uuid('Select a state'),
  cityId: z.string().uuid('Select a city'),
  name: z.string().trim().min(2).max(160),
  postalCode: z.string().trim().max(16).optional(),
  status: locationStatusSchema,
});

type CountryForm = z.infer<typeof countryFormSchema>;
type StateForm = z.infer<typeof stateFormSchema>;
type CityForm = z.infer<typeof cityFormSchema>;
type LocalityForm = z.infer<typeof localityFormSchema>;
type FrontendModalCityItem = {
  cityId: string;
  cityName: string;
  countryId: string;
  countryCode: string;
  countryName: string;
  sortOrder: number;
  iconMediaId: string | null;
  iconUrl: string | null;
};

function trimOrUndefined(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function statusTone(status: LocationStatus): 'success' | 'warning' {
  return status === 'ACTIVE' ? 'success' : 'warning';
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function modalTitle(modal: LocationModalState): string {
  const mode = modal.item ? 'Edit' : 'Add';
  if (modal.kind === 'country') return `${mode} country`;
  if (modal.kind === 'state') return `${mode} state`;
  if (modal.kind === 'city') return `${mode} city`;
  return `${mode} locality`;
}

export function LocationsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const frontendModalHydrated = useRef(false);
  const [tab, setTab] = useState<LocationTab>('countries');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'' | LocationStatus>('');
  const [page, setPage] = useState(1);
  const [countryId, setCountryId] = useState('');
  const [stateId, setStateId] = useState('');
  const [cityId, setCityId] = useState('');
  const [modal, setModal] = useState<LocationModalState | null>(null);
  const [frontendCitySearch, setFrontendCitySearch] = useState('');
  const [frontendModalCountryId, setFrontendModalCountryId] = useState('');
  const [frontendSelectedCities, setFrontendSelectedCities] = useState<
    FrontendModalCityItem[]
  >([]);
  const [frontendUploadingCityId, setFrontendUploadingCityId] = useState<string | null>(null);

  const optionsQuery = useQuery({
    queryKey: ['admin', 'locations', 'options', { countryId, stateId, cityId }],
    queryFn: () =>
      api.adminLocationOptions({
        countryId: countryId || undefined,
        stateId: stateId || undefined,
        cityId: cityId || undefined,
        includeArchived: true,
      }),
  });

  const frontendModalCitiesQuery = useQuery({
    queryKey: ['admin', 'locations', 'frontend-modal-cities'],
    queryFn: () => api.adminFrontendLocationModalCities(),
  });

  const frontendCitySearchQuery = useQuery({
    queryKey: ['admin', 'locations', 'frontend-modal-city-search', frontendCitySearch, frontendModalCountryId],
    queryFn: () =>
      api.adminListLocationCities({
        q: frontendCitySearch.trim() || undefined,
        status: 'ACTIVE',
        countryId: frontendModalCountryId || undefined,
        page: 1,
        pageSize: 40,
      }),
    placeholderData: (previous) => previous,
  });

  useEffect(() => {
    if (!countryId && optionsQuery.data?.defaultCountryId) {
      setCountryId(optionsQuery.data.defaultCountryId);
    }
  }, [countryId, optionsQuery.data?.defaultCountryId]);

  useEffect(() => {
    if (!frontendModalCountryId && optionsQuery.data?.defaultCountryId) {
      setFrontendModalCountryId(optionsQuery.data.defaultCountryId);
    }
  }, [frontendModalCountryId, optionsQuery.data?.defaultCountryId]);

  useEffect(() => {
    if (!frontendModalCitiesQuery.data || frontendModalHydrated.current) return;
    setFrontendSelectedCities(frontendModalCitiesQuery.data.items);
    frontendModalHydrated.current = true;
  }, [frontendModalCitiesQuery.data]);

  const activeFrontendModalCountryId =
    frontendModalCountryId || optionsQuery.data?.defaultCountryId || '';

  const countriesQuery = useQuery({
    queryKey: ['admin', 'locations', 'countries', { search, status, page }],
    queryFn: () =>
      api.adminListLocationCountries({
        q: search || undefined,
        status: status || undefined,
        page,
        pageSize: 20,
      }),
    enabled: tab === 'countries',
    placeholderData: (previous) => previous,
  });

  const statesQuery = useQuery({
    queryKey: ['admin', 'locations', 'states', { search, status, page, countryId }],
    queryFn: () =>
      api.adminListLocationStates({
        q: search || undefined,
        status: status || undefined,
        countryId: countryId || undefined,
        page,
        pageSize: 20,
      }),
    enabled: tab === 'states',
    placeholderData: (previous) => previous,
  });

  const citiesQuery = useQuery({
    queryKey: ['admin', 'locations', 'cities', { search, status, page, countryId, stateId }],
    queryFn: () =>
      api.adminListLocationCities({
        q: search || undefined,
        status: status || undefined,
        countryId: countryId || undefined,
        stateId: stateId || undefined,
        page,
        pageSize: 20,
      }),
    enabled: tab === 'cities',
    placeholderData: (previous) => previous,
  });

  const localitiesQuery = useQuery({
    queryKey: ['admin', 'locations', 'localities', { search, status, page, countryId, stateId, cityId }],
    queryFn: () =>
      api.adminListLocationLocalities({
        q: search || undefined,
        status: status || undefined,
        countryId: countryId || undefined,
        stateId: stateId || undefined,
        cityId: cityId || undefined,
        page,
        pageSize: 20,
      }),
    enabled: tab === 'localities',
    placeholderData: (previous) => previous,
  });

  const activeQuery = useMemo(() => {
    if (tab === 'countries') return countriesQuery;
    if (tab === 'states') return statesQuery;
    if (tab === 'cities') return citiesQuery;
    return localitiesQuery;
  }, [citiesQuery, countriesQuery, localitiesQuery, statesQuery, tab]);

  const activeTab = tabs.find((entry) => entry.id === tab) ?? tabs[0]!;

  const invalidateAll = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'locations'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'venue'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'venues'] }),
    ]);
  };

  const frontendModalMutation = useMutation({
    mutationFn: (items: FrontendModalCityItem[]) =>
      api.updateAdminFrontendLocationModalCities({
        countryId: activeFrontendModalCountryId,
        items: items.map((item) => ({
          cityId: item.cityId,
          iconMediaId: item.iconMediaId,
        })),
      }),
    onSuccess: async (response) => {
      setFrontendSelectedCities(response.items);
      frontendModalHydrated.current = true;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'locations', 'frontend-modal-cities'] }),
        queryClient.invalidateQueries({ queryKey: ['demo-location-cities'] }),
        queryClient.invalidateQueries({ queryKey: ['public-location-cities'] }),
      ]);
      toast({ tone: 'success', title: 'Frontend location modal updated' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not update frontend location modal',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const uploadFrontendCityIcon = async (cityId: string, file: File): Promise<void> => {
    setFrontendUploadingCityId(cityId);

    try {
      const presigned = await api.adminPresignMediaUpload(buildCountryFlagUploadRequest(file));
      await uploadToPresignedUrl(file, presigned);
      const finalized = await api.adminFinalizeMediaUpload({ mediaId: presigned.mediaId });
      const iconUrl = resolveUploadedImagePreviewUrl(finalized);

      setFrontendSelectedCities((current) =>
        current.map((item) =>
          item.cityId === cityId
            ? {
                ...item,
                iconMediaId: finalized.id,
                iconUrl,
              }
            : item,
        ),
      );
      toast({ tone: 'success', title: 'City icon uploaded' });
    } catch (error) {
      toast({
        tone: 'error',
        title: 'Could not upload the city icon',
        description: toErrorMessage(error, 'Please retry.'),
      });
    } finally {
      setFrontendUploadingCityId(null);
    }
  };

  const frontendModalDirty = useMemo(() => {
    const current = getCountryScopedCities(
      frontendModalCitiesQuery.data?.items ?? [],
      activeFrontendModalCountryId,
    );
    const selected = getCountryScopedCities(frontendSelectedCities, activeFrontendModalCountryId);
    return JSON.stringify(current) !== JSON.stringify(selected);
  }, [
    activeFrontendModalCountryId,
    frontendModalCitiesQuery.data?.items,
    frontendSelectedCities,
  ]);

  const frontendSearchResults = frontendCitySearchQuery.data?.items ?? [];
  const chosenFrontendIds = new Set(frontendSelectedCities.map((item) => item.cityId));
  const visibleFrontendCities = getCountryScopedCities(
    frontendSelectedCities,
    activeFrontendModalCountryId,
  );
  const hiddenFrontendCitiesCount = activeFrontendModalCountryId
    ? frontendSelectedCities.length - visibleFrontendCities.length
    : 0;

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="System"
        title="Location masters"
        description="Manage the country, state, city, and locality hierarchy used by venue records."
        meta={<AdminStatusBadge label={activeTab.label} tone="default" />}
      />

      <div className="rounded-[12px] border border-slate-200 bg-white p-6 shadow-[var(--shadow-xs)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              Frontend location modal
            </p>
            <h2 className="mt-2 text-xl font-semibold text-slate-950">
              Choose up to 10 cities, their order, and their icons
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
              These cities appear in the public location popup. You can control the display order and optionally upload one icon per city for a more branded picker.
            </p>
          </div>
          <AdminStatusBadge
            label={frontendModalDirty ? 'Unsaved city order' : 'Saved'}
            tone={frontendModalDirty ? 'warning' : 'success'}
          />
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
          <div className="space-y-4">
            <AdminField label="Country filter">
              <select
                className="admin-select"
                value={frontendModalCountryId}
                onChange={(event) => {
                  setFrontendModalCountryId(event.target.value);
                  setFrontendCitySearch('');
                }}
              >
                <option value="">All countries</option>
                {optionsQuery.data?.countries.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </AdminField>
            <AdminField label="Add cities">
              <SearchableLocationField
                value={frontendCitySearch}
                onValueChange={setFrontendCitySearch}
                options={
                  frontendSearchResults.filter((item) => !chosenFrontendIds.has(item.id)) as SearchableLocationOption[]
                }
                onSelect={(option) => {
                  if (
                    !activeFrontendModalCountryId ||
                    visibleFrontendCities.length >= 10 ||
                    chosenFrontendIds.has(option.id)
                  ) {
                    return;
                  }
                  const selectedCity = frontendSearchResults.find((item) => item.id === option.id);
                  const selectedCountry = optionsQuery.data?.countries.find(
                    (country) => country.id === selectedCity?.countryId,
                  );
                  if (!selectedCity) return;
                  setFrontendSelectedCities((current) =>
                    replaceCountryScopedCities(current, activeFrontendModalCountryId, [
                      ...getCountryScopedCities(current, activeFrontendModalCountryId),
                      {
                        cityId: selectedCity.id,
                        cityName: selectedCity.name,
                        countryId: selectedCity.countryId,
                        countryCode: selectedCountry?.code?.toLowerCase() ?? '',
                        countryName: selectedCity.countryName,
                        sortOrder: visibleFrontendCities.length,
                        iconMediaId: null,
                        iconUrl: null,
                      },
                    ]),
                  );
                  setFrontendCitySearch('');
                }}
                placeholder="Search Jaipur, Udaipur, Nakoda…"
                emptyMessage="No city found"
                disabled={!activeFrontendModalCountryId || visibleFrontendCities.length >= 10}
              />
            </AdminField>
            <p className="text-xs text-slate-500">
              Selected for this country: {visibleFrontendCities.length}/10
              {hiddenFrontendCitiesCount > 0
                ? ` · ${hiddenFrontendCitiesCount} saved in other countries`
                : ''}
            </p>
          </div>

          <div className="rounded-[12px] border border-slate-200 bg-slate-50/80 p-4">
            <p className="admin-section-title">Selected cities</p>
            {visibleFrontendCities.length === 0 ? (
              <p className="mt-3 text-sm leading-6 text-slate-500">
                {frontendSelectedCities.length === 0
                  ? 'No city override saved yet.'
                  : 'No selected cities match the current country filter.'}
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {visibleFrontendCities.map((item, visibleIndex) => {
                  return (
                    <div
                      key={item.cityId}
                      className="rounded-[10px] border border-slate-200 bg-white p-4 text-sm text-slate-700"
                    >
                    <div className="flex flex-wrap items-start gap-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                          {item.iconUrl ? (
                            <img
                              src={item.iconUrl}
                              alt={`${item.cityName} icon`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-lg font-semibold text-slate-400">
                              {item.cityName.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                            Position {visibleIndex + 1}
                          </p>
                          <p className="mt-1 font-semibold text-slate-950">{item.cityName}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {item.countryName} · {item.countryCode.toUpperCase()}
                          </p>
                        </div>
                      </div>

                      <div className="ml-auto flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className="rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-500 hover:border-slate-300 hover:text-slate-700"
                          disabled={visibleIndex === 0}
                          onClick={() =>
                            setFrontendSelectedCities((current) =>
                              moveCountryScopedCities(
                                current,
                                activeFrontendModalCountryId,
                                visibleIndex,
                                visibleIndex - 1,
                              ),
                            )
                          }
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-500 hover:border-slate-300 hover:text-slate-700"
                          disabled={visibleIndex === visibleFrontendCities.length - 1}
                          onClick={() =>
                            setFrontendSelectedCities((current) =>
                              moveCountryScopedCities(
                                current,
                                activeFrontendModalCountryId,
                                visibleIndex,
                                visibleIndex + 1,
                              ),
                            )
                          }
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="rounded-full border border-rose-200 px-2 py-0.5 text-xs text-rose-600 hover:border-rose-300"
                          onClick={() =>
                            setFrontendSelectedCities((current) =>
                              removeCountryScopedCity(
                                current,
                                activeFrontendModalCountryId,
                                item.cityId,
                              ),
                            )
                          }
                        >
                          ×
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <label className="admin-btn-secondary cursor-pointer">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={frontendUploadingCityId === item.cityId}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            void uploadFrontendCityIcon(item.cityId, file);
                            event.currentTarget.value = '';
                          }}
                        />
                        <AdminIcon name="image" className="h-4 w-4" />
                        {frontendUploadingCityId === item.cityId
                          ? 'Uploading icon…'
                          : item.iconMediaId
                            ? 'Replace icon'
                            : 'Upload icon'}
                      </label>
                      {item.iconMediaId ? (
                        <button
                          type="button"
                          className="admin-btn-secondary"
                          onClick={() =>
                            setFrontendSelectedCities((current) =>
                              current.map((candidate) =>
                                candidate.cityId === item.cityId
                                  ? {
                                      ...candidate,
                                      iconMediaId: null,
                                      iconUrl: null,
                                    }
                                  : candidate,
                              ),
                            )
                          }
                        >
                          Remove icon
                        </button>
                      ) : null}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="admin-btn-primary"
                disabled={
                  !activeFrontendModalCountryId ||
                  !frontendModalDirty ||
                  frontendModalMutation.isPending
                }
                onClick={() => frontendModalMutation.mutate(visibleFrontendCities)}
              >
                <AdminIcon name="checkCircle" className="h-4 w-4" />
                {frontendModalMutation.isPending ? 'Saving modal config…' : 'Save frontend cities'}
              </button>
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={!activeFrontendModalCountryId || visibleFrontendCities.length === 0}
                onClick={() =>
                  setFrontendSelectedCities((current) =>
                    replaceCountryScopedCities(current, activeFrontendModalCountryId, []),
                  )
                }
              >
                Clear this country
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-[12px] border border-slate-200 bg-white p-3 shadow-[var(--shadow-xs)]">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => {
                setTab(entry.id);
                setPage(1);
              }}
              className={[
                'rounded-[10px] border px-4 py-4 text-left transition',
                tab === entry.id
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-[0_1px_2px_rgba(0,113,227,0.28)]'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white',
              ].join(' ')}
            >
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] opacity-70">
                {entry.eyebrow}
              </div>
              <div className="mt-2 text-base font-semibold">{entry.label}</div>
            </button>
          ))}
        </div>
      </div>

      <AdminFilterBar
        footer={
          <>
            <span className="admin-soft-pill">
              <AdminIcon name="layers" className="h-4 w-4 text-slate-400" />
              {tabLabel(tab)} in focus
            </span>
            <span className="admin-soft-pill">
              <AdminIcon name="search" className="h-4 w-4 text-slate-400" />
              {(activeQuery.data?.total ?? 0).toLocaleString('en-IN')} matches
            </span>
          </>
        }
      >
        <div className="md:col-span-2 xl:col-span-2">
          <AdminFilterField label="Search">
            <div className="relative">
              <AdminIcon
                name="search"
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                className="admin-input pl-11"
                placeholder={`Search ${tabLabel(tab).toLowerCase()} by name`}
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </div>
          </AdminFilterField>
        </div>

        <AdminFilterField label="Status">
          <select
            className="admin-select"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as '' | LocationStatus);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </AdminFilterField>

        <AdminFilterField label="Country">
          <select
            className="admin-select"
            value={countryId}
            onChange={(event) => {
              const nextCountryId = event.target.value;
              setCountryId(nextCountryId);
              setStateId('');
              setCityId('');
              setPage(1);
            }}
          >
            <option value="">All countries</option>
            {optionsQuery.data?.countries.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </AdminFilterField>

        {(tab === 'states' || tab === 'cities' || tab === 'localities') ? (
          <AdminFilterField label="State">
            <select
              className="admin-select"
              value={stateId}
              onChange={(event) => {
                const nextStateId = event.target.value;
                setStateId(nextStateId);
                setCityId('');
                setPage(1);
              }}
            >
              <option value="">All states</option>
              {optionsQuery.data?.states.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </AdminFilterField>
        ) : null}

        {tab === 'localities' ? (
          <AdminFilterField label="City">
            <select
              className="admin-select"
              value={cityId}
              onChange={(event) => {
                setCityId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All cities</option>
              {optionsQuery.data?.cities.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </AdminFilterField>
        ) : null}
      </AdminFilterBar>

      <section className="flex items-center justify-between gap-4">
        <div>
          <p className="admin-section-title">{activeTab.eyebrow}</p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-950">{activeTab.label}</h2>
          <p className="mt-2 text-sm text-slate-500">
            Keep the admin hierarchy clean so venue operators always select the right location path.
          </p>
        </div>
        <button
          type="button"
          className="admin-btn-primary"
          onClick={() =>
            setModal(
              tab === 'countries'
                ? { kind: 'country' }
                : tab === 'states'
                  ? { kind: 'state', defaultCountryId: countryId || optionsQuery.data?.defaultCountryId || undefined }
                  : tab === 'cities'
                    ? {
                        kind: 'city',
                        defaultCountryId: countryId || optionsQuery.data?.defaultCountryId || undefined,
                        defaultStateId: stateId || undefined,
                      }
                    : {
                        kind: 'locality',
                        defaultCountryId: countryId || optionsQuery.data?.defaultCountryId || undefined,
                        defaultStateId: stateId || undefined,
                        defaultCityId: cityId || undefined,
                      },
            )
          }
        >
          <AdminIcon name="plus" className="h-4 w-4" />
          Add {tabLabel(tab).replace("Countrie", "Country").replace("Localitie", "Locality").slice(0, -1)}
        </button>
      </section>

      <AdminTableShell
        footer={
          <AdminPagination
            page={activeQuery.data?.page ?? page}
            pageSize={activeQuery.data?.pageSize ?? 20}
            total={activeQuery.data?.total ?? 0}
            onChange={setPage}
          />
        }
      >
        {renderTable(tab, activeQuery, setModal)}
      </AdminTableShell>

      {modal?.kind === 'country' ? (
        <CountryModal
          modal={modal}
          onClose={() => setModal(null)}
          onSaved={async () => {
            await invalidateAll();
            setModal(null);
          }}
        />
      ) : null}

      {modal?.kind === 'state' ? (
        <StateModal
          modal={modal}
          onClose={() => setModal(null)}
          onSaved={async () => {
            await invalidateAll();
            setModal(null);
          }}
        />
      ) : null}

      {modal?.kind === 'city' ? (
        <CityModal
          modal={modal}
          onClose={() => setModal(null)}
          onSaved={async () => {
            await invalidateAll();
            setModal(null);
          }}
        />
      ) : null}

      {modal?.kind === 'locality' ? (
        <LocalityModal
          modal={modal}
          onClose={() => setModal(null)}
          onSaved={async () => {
            await invalidateAll();
            setModal(null);
          }}
        />
      ) : null}
    </AdminPage>
  );
}

function renderTable(
  tab: LocationTab,
  query:
    | ReturnType<typeof useQuery<Awaited<ReturnType<typeof api.adminListLocationCountries>>>>
    | ReturnType<typeof useQuery<Awaited<ReturnType<typeof api.adminListLocationStates>>>>
    | ReturnType<typeof useQuery<Awaited<ReturnType<typeof api.adminListLocationCities>>>>
    | ReturnType<typeof useQuery<Awaited<ReturnType<typeof api.adminListLocationLocalities>>>>,
  onEdit: (value: LocationModalState) => void,
): JSX.Element {
  if (query.isLoading) {
    return (
      <tbody>
        <tr>
          <AdminTableCell colSpan={7}>
            <div className="py-10">
              <LogoLoader label={`Loading ${tabLabel(tab).toLowerCase()}…`} size={72} />
            </div>
          </AdminTableCell>
        </tr>
      </tbody>
    );
  }

  if (query.isError) {
    return (
      <tbody>
        <tr>
          <AdminTableCell colSpan={7}>
            <div className="admin-alert-danger">{toErrorMessage(query.error, 'Could not load locations.')}</div>
          </AdminTableCell>
        </tr>
      </tbody>
    );
  }

  const items = query.data?.items ?? [];
  if (items.length === 0) {
    return (
      <tbody>
        <tr>
          <AdminTableCell colSpan={7} className="p-0">
            <AdminEmptyState
              illustration="/theme/illustrations/rocket.png"
              title={`No ${tabLabel(tab).toLowerCase()} match the current filters`}
              description="Try another search phrase or relax the parent filters."
            />
          </AdminTableCell>
        </tr>
      </tbody>
    );
  }

  if (tab === 'countries') {
    return (
      <>
        <thead>
          <tr>
            <AdminTableHeadCell>Country</AdminTableHeadCell>
            <AdminTableHeadCell>Code</AdminTableHeadCell>
            <AdminTableHeadCell>Status</AdminTableHeadCell>
            <AdminTableHeadCell>Updated</AdminTableHeadCell>
            <AdminTableHeadCell className="text-right">Action</AdminTableHeadCell>
          </tr>
        </thead>
        <tbody>
          {(items as AdminLocationCountry[]).map((row) => (
            <tr key={row.id}>
              <AdminTableCell>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50">
                    {row.flagIconUrl ? (
                      <img src={row.flagIconUrl} alt="" className="h-full w-full object-contain p-1" />
                    ) : (
                      <span className="text-[10px] font-semibold tracking-[0.14em] text-slate-500">
                        {row.code.slice(0, 2)}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="font-medium text-slate-900">{row.name}</div>
                    <div className="mt-1 text-xs text-slate-500">{row.slug}</div>
                  </div>
                </div>
              </AdminTableCell>
              <AdminTableCell>{row.code}</AdminTableCell>
              <AdminTableCell>
                <AdminStatusBadge label={row.status.toLowerCase()} tone={statusTone(row.status)} />
              </AdminTableCell>
              <AdminTableCell>{formatDate(row.updatedAt)}</AdminTableCell>
              <AdminTableCell className="text-right">
                <button type="button" className="admin-btn-secondary" onClick={() => onEdit({ kind: 'country', item: row })}>
                  <AdminIcon name="edit" className="h-4 w-4" />
                  Edit
                </button>
              </AdminTableCell>
            </tr>
          ))}
        </tbody>
      </>
    );
  }

  if (tab === 'states') {
    return (
      <>
        <thead>
          <tr>
            <AdminTableHeadCell>State</AdminTableHeadCell>
            <AdminTableHeadCell>Country</AdminTableHeadCell>
            <AdminTableHeadCell>Code</AdminTableHeadCell>
            <AdminTableHeadCell>Status</AdminTableHeadCell>
            <AdminTableHeadCell>Updated</AdminTableHeadCell>
            <AdminTableHeadCell className="text-right">Action</AdminTableHeadCell>
          </tr>
        </thead>
        <tbody>
          {(items as AdminLocationState[]).map((row) => (
            <tr key={row.id}>
              <AdminTableCell>
                <div className="font-medium text-slate-900">{row.name}</div>
                <div className="mt-1 text-xs text-slate-500">{row.slug}</div>
              </AdminTableCell>
              <AdminTableCell>{row.countryName}</AdminTableCell>
              <AdminTableCell>{row.code ?? '—'}</AdminTableCell>
              <AdminTableCell>
                <AdminStatusBadge label={row.status.toLowerCase()} tone={statusTone(row.status)} />
              </AdminTableCell>
              <AdminTableCell>{formatDate(row.updatedAt)}</AdminTableCell>
              <AdminTableCell className="text-right">
                <button type="button" className="admin-btn-secondary" onClick={() => onEdit({ kind: 'state', item: row })}>
                  <AdminIcon name="edit" className="h-4 w-4" />
                  Edit
                </button>
              </AdminTableCell>
            </tr>
          ))}
        </tbody>
      </>
    );
  }

  if (tab === 'cities') {
    return (
      <>
        <thead>
          <tr>
            <AdminTableHeadCell>City</AdminTableHeadCell>
            <AdminTableHeadCell>State</AdminTableHeadCell>
            <AdminTableHeadCell>Country</AdminTableHeadCell>
            <AdminTableHeadCell>Status</AdminTableHeadCell>
            <AdminTableHeadCell>Updated</AdminTableHeadCell>
            <AdminTableHeadCell className="text-right">Action</AdminTableHeadCell>
          </tr>
        </thead>
        <tbody>
          {(items as AdminLocationCity[]).map((row) => (
            <tr key={row.id}>
              <AdminTableCell>
                <div className="font-medium text-slate-900">{row.name}</div>
                <div className="mt-1 text-xs text-slate-500">{row.slug}</div>
              </AdminTableCell>
              <AdminTableCell>{row.stateName}</AdminTableCell>
              <AdminTableCell>{row.countryName}</AdminTableCell>
              <AdminTableCell>
                <AdminStatusBadge label={row.status.toLowerCase()} tone={statusTone(row.status)} />
              </AdminTableCell>
              <AdminTableCell>{formatDate(row.updatedAt)}</AdminTableCell>
              <AdminTableCell className="text-right">
                <button type="button" className="admin-btn-secondary" onClick={() => onEdit({ kind: 'city', item: row })}>
                  <AdminIcon name="edit" className="h-4 w-4" />
                  Edit
                </button>
              </AdminTableCell>
            </tr>
          ))}
        </tbody>
      </>
    );
  }

  return (
    <>
      <thead>
        <tr>
          <AdminTableHeadCell>Locality</AdminTableHeadCell>
          <AdminTableHeadCell>City</AdminTableHeadCell>
          <AdminTableHeadCell>State</AdminTableHeadCell>
          <AdminTableHeadCell>Postal code</AdminTableHeadCell>
          <AdminTableHeadCell>Status</AdminTableHeadCell>
          <AdminTableHeadCell>Updated</AdminTableHeadCell>
          <AdminTableHeadCell className="text-right">Action</AdminTableHeadCell>
        </tr>
      </thead>
      <tbody>
        {(items as AdminLocationLocality[]).map((row) => (
          <tr key={row.id}>
            <AdminTableCell>
              <div className="font-medium text-slate-900">{row.name}</div>
              <div className="mt-1 text-xs text-slate-500">{row.slug}</div>
            </AdminTableCell>
            <AdminTableCell>{row.cityName}</AdminTableCell>
            <AdminTableCell>{row.stateName}</AdminTableCell>
            <AdminTableCell>{row.postalCode ?? '—'}</AdminTableCell>
            <AdminTableCell>
              <AdminStatusBadge label={row.status.toLowerCase()} tone={statusTone(row.status)} />
            </AdminTableCell>
            <AdminTableCell>{formatDate(row.updatedAt)}</AdminTableCell>
            <AdminTableCell className="text-right">
              <button type="button" className="admin-btn-secondary" onClick={() => onEdit({ kind: 'locality', item: row })}>
                <AdminIcon name="edit" className="h-4 w-4" />
                Edit
              </button>
            </AdminTableCell>
          </tr>
        ))}
      </tbody>
    </>
  );
}

function CountryModal({
  modal,
  onClose,
  onSaved,
}: {
  modal: Extract<LocationModalState, { kind: 'country' }>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}): JSX.Element {
  const { toast } = useToast();
  const [flagPreviewUrl, setFlagPreviewUrl] = useState<string | null>(modal.item?.flagIconUrl ?? null);
  const [uploadingFlag, setUploadingFlag] = useState(false);
  const mutation = useMutation({
    mutationFn: (values: CountryForm) =>
      modal.item
        ? api.adminUpdateLocationCountry(modal.item.id, values)
        : api.adminCreateLocationCountry(values),
    onSuccess: async () => {
      toast({ tone: 'success', title: `Country ${modal.item ? 'updated' : 'created'}` });
      await onSaved();
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not save the country',
        description: toErrorMessage(error, 'Please review the form and retry.'),
      });
    },
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CountryForm>({
    resolver: zodResolver(countryFormSchema),
    defaultValues: {
      code: modal.item?.code ?? 'IN',
      name: modal.item?.name ?? 'India',
      flagMediaId: modal.item?.flagMediaId ?? null,
      status: modal.item?.status ?? 'ACTIVE',
    },
  });
  const flagMediaId = watch('flagMediaId');

  const uploadCountryFlag = async (file: File): Promise<void> => {
    setUploadingFlag(true);

    try {
      const presigned = await api.adminPresignMediaUpload(buildCountryFlagUploadRequest(file));
      await uploadToPresignedUrl(file, presigned);
      const finalized = await api.adminFinalizeMediaUpload({ mediaId: presigned.mediaId });
      const previewUrl = resolveUploadedImagePreviewUrl(finalized);
      setValue('flagMediaId', finalized.id, { shouldDirty: true, shouldValidate: true });
      setFlagPreviewUrl(previewUrl);
      toast({ tone: 'success', title: 'Country flag uploaded' });
    } catch (error) {
      toast({
        tone: 'error',
        title: 'Could not upload the country flag',
        description: toErrorMessage(error, 'Please retry.'),
      });
    } finally {
      setUploadingFlag(false);
    }
  };

  return (
    <AdminModalShell
      eyebrow="Country master"
      title={modalTitle(modal)}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="admin-btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            form="country-form"
            disabled={isSubmitting || mutation.isPending}
            className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending ? 'Saving…' : modal.item ? 'Save country' : 'Create country'}
          </button>
        </>
      }
    >
      <form id="country-form" onSubmit={handleSubmit((values) => mutation.mutate(values))} className="grid gap-4 md:grid-cols-2">
        <AdminField label="Country name" required error={errors.name?.message}>
          <input className="admin-input" {...register('name')} />
        </AdminField>
        <AdminField label="Code" required error={errors.code?.message} hint="Use ISO2 when possible, for example IN.">
          <input className="admin-input" {...register('code')} />
        </AdminField>
        <AdminField label="Status" required error={errors.status?.message}>
          <select className="admin-select" {...register('status')}>
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </AdminField>
        <div className="md:col-span-2">
          <AdminField
            label="Flag icon"
            hint="Upload an SVG, PNG, WebP, or JPG flag so the public country selector can show it beside the country code and name."
          >
            <div className="flex flex-wrap items-center gap-4 rounded-[12px] border border-slate-200 bg-slate-50 p-4">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-[10px] border border-slate-200 bg-white p-2">
                {flagPreviewUrl ? (
                  <img src={flagPreviewUrl} alt="" className="h-full w-full object-contain" />
                ) : (
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                    {watch('code').slice(0, 2) || 'FL'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-3">
                <label className="admin-btn-secondary cursor-pointer">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg"
                    className="hidden"
                    disabled={uploadingFlag}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      void uploadCountryFlag(file);
                      event.currentTarget.value = '';
                    }}
                  />
                  <AdminIcon name="image" className="h-4 w-4" />
                  {uploadingFlag ? 'Uploading flag…' : flagMediaId ? 'Replace flag' : 'Upload flag'}
                </label>
                {flagMediaId ? (
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={() => {
                      setValue('flagMediaId', null, { shouldDirty: true, shouldValidate: true });
                      setFlagPreviewUrl(null);
                    }}
                  >
                    Remove flag
                  </button>
                ) : null}
              </div>
            </div>
          </AdminField>
        </div>
      </form>
    </AdminModalShell>
  );
}

function StateModal({
  modal,
  onClose,
  onSaved,
}: {
  modal: Extract<LocationModalState, { kind: 'state' }>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}): JSX.Element {
  const { toast } = useToast();
  const optionsQuery = useQuery({
    queryKey: ['admin', 'locations', 'state-modal-options'],
    queryFn: () => api.adminLocationOptions({ includeArchived: true }),
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<StateForm>({
    resolver: zodResolver(stateFormSchema),
    defaultValues: {
      countryId: modal.item?.countryId ?? modal.defaultCountryId ?? '',
      code: modal.item?.code ?? '',
      name: modal.item?.name ?? '',
      status: modal.item?.status ?? 'ACTIVE',
    },
  });

  const selectedCountryId = watch('countryId');

  useEffect(() => {
    if (selectedCountryId || !optionsQuery.data?.defaultCountryId) return;
    setValue('countryId', optionsQuery.data.defaultCountryId);
  }, [optionsQuery.data?.defaultCountryId, selectedCountryId, setValue]);

  useEffect(() => {
    if (selectedCountryId || !modal.defaultCountryId) return;
    setValue('countryId', modal.defaultCountryId);
  }, [modal.defaultCountryId, selectedCountryId, setValue]);

  const mutation = useMutation({
    mutationFn: (values: StateForm) =>
      modal.item
        ? api.adminUpdateLocationState(modal.item.id, {
            countryId: values.countryId,
            code: trimOrUndefined(values.code),
            name: values.name,
            status: values.status,
          })
        : api.adminCreateLocationState({
            countryId: values.countryId,
            code: trimOrUndefined(values.code),
            name: values.name,
            status: values.status,
          }),
    onSuccess: async () => {
      toast({ tone: 'success', title: `State ${modal.item ? 'updated' : 'created'}` });
      await onSaved();
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not save the state',
        description: toErrorMessage(error, 'Please review the form and retry.'),
      });
    },
  });

  return (
    <AdminModalShell
      eyebrow="State master"
      title={modalTitle(modal)}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="admin-btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            form="state-form"
            disabled={isSubmitting || mutation.isPending}
            className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending ? 'Saving…' : modal.item ? 'Save state' : 'Create state'}
          </button>
        </>
      }
    >
      <form id="state-form" onSubmit={handleSubmit((values) => mutation.mutate(values))} className="grid gap-4 md:grid-cols-2">
        <AdminField label="Country" required error={errors.countryId?.message}>
          <select className="admin-select" {...register('countryId')}>
            <option value="">Select country</option>
            {optionsQuery.data?.countries.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </AdminField>
        <AdminField label="State code" error={errors.code?.message}>
          <input className="admin-input" placeholder="KA" {...register('code')} />
        </AdminField>
        <AdminField label="State name" required error={errors.name?.message}>
          <input className="admin-input" {...register('name')} />
        </AdminField>
        <AdminField label="Status" required error={errors.status?.message}>
          <select className="admin-select" {...register('status')}>
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </AdminField>
      </form>
    </AdminModalShell>
  );
}

function CityModal({
  modal,
  onClose,
  onSaved,
}: {
  modal: Extract<LocationModalState, { kind: 'city' }>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}): JSX.Element {
  const { toast } = useToast();
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CityForm>({
    resolver: zodResolver(cityFormSchema),
    defaultValues: {
      countryId: modal.item?.countryId ?? modal.defaultCountryId ?? '',
      stateId: modal.item?.stateId ?? modal.defaultStateId ?? '',
      name: modal.item?.name ?? '',
      status: modal.item?.status ?? 'ACTIVE',
    },
  });

  const selectedCountryId = watch('countryId');
  const selectedStateId = watch('stateId');

  const optionsQuery = useQuery({
    queryKey: ['admin', 'locations', 'city-modal-options', { selectedCountryId }],
    queryFn: () =>
      api.adminLocationOptions({
        countryId: selectedCountryId || undefined,
        includeArchived: true,
      }),
  });

  useEffect(() => {
    if (selectedCountryId || !optionsQuery.data?.defaultCountryId) return;
    setValue('countryId', optionsQuery.data.defaultCountryId);
  }, [optionsQuery.data?.defaultCountryId, selectedCountryId, setValue]);

  useEffect(() => {
    if (selectedCountryId || !modal.defaultCountryId) return;
    setValue('countryId', modal.defaultCountryId);
  }, [modal.defaultCountryId, selectedCountryId, setValue]);

  useEffect(() => {
    if (selectedStateId || !modal.defaultStateId) return;
    if (!optionsQuery.data?.states.some((item) => item.id === modal.defaultStateId)) return;
    setValue('stateId', modal.defaultStateId);
  }, [modal.defaultStateId, optionsQuery.data?.states, selectedStateId, setValue]);

  useEffect(() => {
    if (!selectedStateId) return;
    if (optionsQuery.data?.states.some((item) => item.id === selectedStateId)) return;
    setValue('stateId', '');
  }, [optionsQuery.data?.states, selectedStateId, setValue]);

  const mutation = useMutation({
    mutationFn: (values: CityForm) =>
      modal.item
        ? api.adminUpdateLocationCity(modal.item.id, {
            stateId: values.stateId,
            name: values.name,
            status: values.status,
          })
        : api.adminCreateLocationCity({
            stateId: values.stateId,
            name: values.name,
            status: values.status,
          }),
    onSuccess: async () => {
      toast({ tone: 'success', title: `City ${modal.item ? 'updated' : 'created'}` });
      await onSaved();
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not save the city',
        description: toErrorMessage(error, 'Please review the form and retry.'),
      });
    },
  });

  return (
    <AdminModalShell
      eyebrow="City master"
      title={modalTitle(modal)}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="admin-btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            form="city-form"
            disabled={isSubmitting || mutation.isPending}
            className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending ? 'Saving…' : modal.item ? 'Save city' : 'Create city'}
          </button>
        </>
      }
    >
      <form id="city-form" onSubmit={handleSubmit((values) => mutation.mutate(values))} className="grid gap-4 md:grid-cols-2">
        <AdminField label="Country" required error={errors.countryId?.message}>
          <select className="admin-select" {...register('countryId')}>
            <option value="">Select country</option>
            {optionsQuery.data?.countries.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </AdminField>
        <AdminField label="State" required error={errors.stateId?.message}>
          <select className="admin-select" {...register('stateId')}>
            <option value="">Select state</option>
            {optionsQuery.data?.states.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </AdminField>
        <AdminField label="City name" required error={errors.name?.message}>
          <input className="admin-input" {...register('name')} />
        </AdminField>
        <AdminField label="Status" required error={errors.status?.message}>
          <select className="admin-select" {...register('status')}>
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </AdminField>
      </form>
    </AdminModalShell>
  );
}

function LocalityModal({
  modal,
  onClose,
  onSaved,
}: {
  modal: Extract<LocationModalState, { kind: 'locality' }>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}): JSX.Element {
  const { toast } = useToast();
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LocalityForm>({
    resolver: zodResolver(localityFormSchema),
    defaultValues: {
      countryId: modal.item?.countryId ?? modal.defaultCountryId ?? '',
      stateId: modal.item?.stateId ?? modal.defaultStateId ?? '',
      cityId: modal.item?.cityId ?? modal.defaultCityId ?? '',
      name: modal.item?.name ?? '',
      postalCode: modal.item?.postalCode ?? '',
      status: modal.item?.status ?? 'ACTIVE',
    },
  });

  const selectedCountryId = watch('countryId');
  const selectedStateId = watch('stateId');
  const selectedCityId = watch('cityId');

  const optionsQuery = useQuery({
    queryKey: ['admin', 'locations', 'locality-modal-options', { selectedCountryId, selectedStateId }],
    queryFn: () =>
      api.adminLocationOptions({
        countryId: selectedCountryId || undefined,
        stateId: selectedStateId || undefined,
        includeArchived: true,
      }),
  });

  useEffect(() => {
    if (selectedCountryId || !optionsQuery.data?.defaultCountryId) return;
    setValue('countryId', optionsQuery.data.defaultCountryId);
  }, [optionsQuery.data?.defaultCountryId, selectedCountryId, setValue]);

  useEffect(() => {
    if (selectedCountryId || !modal.defaultCountryId) return;
    setValue('countryId', modal.defaultCountryId);
  }, [modal.defaultCountryId, selectedCountryId, setValue]);

  useEffect(() => {
    if (selectedStateId || !modal.defaultStateId) return;
    if (!optionsQuery.data?.states.some((item) => item.id === modal.defaultStateId)) return;
    setValue('stateId', modal.defaultStateId);
  }, [modal.defaultStateId, optionsQuery.data?.states, selectedStateId, setValue]);

  useEffect(() => {
    if (selectedCityId || !modal.defaultCityId) return;
    if (!optionsQuery.data?.cities.some((item) => item.id === modal.defaultCityId)) return;
    setValue('cityId', modal.defaultCityId);
  }, [modal.defaultCityId, optionsQuery.data?.cities, selectedCityId, setValue]);

  useEffect(() => {
    if (!selectedStateId) return;
    if (optionsQuery.data?.states.some((item) => item.id === selectedStateId)) return;
    setValue('stateId', '');
    setValue('cityId', '');
  }, [optionsQuery.data?.states, selectedStateId, setValue]);

  useEffect(() => {
    if (!selectedCityId) return;
    if (optionsQuery.data?.cities.some((item) => item.id === selectedCityId)) return;
    setValue('cityId', '');
  }, [optionsQuery.data?.cities, selectedCityId, setValue]);

  const mutation = useMutation({
    mutationFn: (values: LocalityForm) =>
      modal.item
        ? api.adminUpdateLocationLocality(modal.item.id, {
            cityId: values.cityId,
            name: values.name,
            postalCode: trimOrUndefined(values.postalCode),
            status: values.status,
          })
        : api.adminCreateLocationLocality({
            cityId: values.cityId,
            name: values.name,
            postalCode: trimOrUndefined(values.postalCode),
            status: values.status,
          }),
    onSuccess: async () => {
      toast({ tone: 'success', title: `Locality ${modal.item ? 'updated' : 'created'}` });
      await onSaved();
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not save the locality',
        description: toErrorMessage(error, 'Please review the form and retry.'),
      });
    },
  });

  return (
    <AdminModalShell
      eyebrow="Locality master"
      title={modalTitle(modal)}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="admin-btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            form="locality-form"
            disabled={isSubmitting || mutation.isPending}
            className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending ? 'Saving…' : modal.item ? 'Save locality' : 'Create locality'}
          </button>
        </>
      }
    >
      <form id="locality-form" onSubmit={handleSubmit((values) => mutation.mutate(values))} className="grid gap-4 md:grid-cols-2">
        <AdminField label="Country" required error={errors.countryId?.message}>
          <select className="admin-select" {...register('countryId')}>
            <option value="">Select country</option>
            {optionsQuery.data?.countries.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </AdminField>
        <AdminField label="State" required error={errors.stateId?.message}>
          <select className="admin-select" {...register('stateId')}>
            <option value="">Select state</option>
            {optionsQuery.data?.states.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </AdminField>
        <AdminField label="City" required error={errors.cityId?.message}>
          <select className="admin-select" {...register('cityId')}>
            <option value="">Select city</option>
            {optionsQuery.data?.cities.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </AdminField>
        <AdminField label="Postal code" error={errors.postalCode?.message}>
          <input className="admin-input" {...register('postalCode')} />
        </AdminField>
        <AdminField label="Locality name" required error={errors.name?.message}>
          <input className="admin-input" {...register('name')} />
        </AdminField>
        <AdminField label="Status" required error={errors.status?.message}>
          <select className="admin-select" {...register('status')}>
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </AdminField>
      </form>
    </AdminModalShell>
  );
}

function tabLabel(tab: LocationTab): string {
  return tabs.find((entry) => entry.id === tab)?.label ?? 'Locations';
}

function moveCity<T extends { sortOrder: number }>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (toIndex < 0 || toIndex >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) return items;
  next.splice(toIndex, 0, moved);
  return next.map((item, index) => ({ ...item, sortOrder: index }));
}

function getCountryScopedCities<T extends { countryId: string }>(
  items: T[],
  countryId: string,
): T[] {
  if (!countryId) return items;
  return items.filter((item) => item.countryId === countryId);
}

function replaceCountryScopedCities<T extends { countryId: string; sortOrder: number }>(
  items: T[],
  countryId: string,
  countryItems: T[],
): T[] {
  const otherItems = countryId ? items.filter((item) => item.countryId !== countryId) : [];
  const normalizedCountryItems = countryItems.map((item, index) => ({
    ...item,
    sortOrder: index,
  }));
  return [...otherItems, ...normalizedCountryItems];
}

function moveCountryScopedCities<T extends { countryId: string; sortOrder: number }>(
  items: T[],
  countryId: string,
  fromIndex: number,
  toIndex: number,
): T[] {
  const scopedItems = getCountryScopedCities(items, countryId);
  return replaceCountryScopedCities(items, countryId, moveCity(scopedItems, fromIndex, toIndex));
}

function removeCountryScopedCity<T extends { countryId: string; cityId: string; sortOrder: number }>(
  items: T[],
  countryId: string,
  cityId: string,
): T[] {
  const scopedItems = getCountryScopedCities(items, countryId).filter(
    (item) => item.cityId !== cityId,
  );
  return replaceCountryScopedCities(items, countryId, scopedItems);
}
