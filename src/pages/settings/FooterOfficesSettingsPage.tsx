// Developed by Builtify.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@vomp/sdk';
import { MAX_ACTIVE_CONTACT_OFFICES, type ContactOffice, type FooterPopularCity } from '@vomp/types';
import { useEffect, useMemo, useRef, useState } from 'react';

import {
  AdminIcon,
  AdminPanel,
  AdminStatusBadge,
  SearchableLocationField,
  type SearchableLocationOption,
} from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';
import {
  EMPTY_CONTACT_OFFICE_FORM,
  OfficeEditorModal,
  useContactOfficeForm,
  type ContactOfficeFormValues,
} from './components/OfficeEditorModal';

type FooterPopularCityDraft = Omit<FooterPopularCity, 'countryCode'> & {
  countryCode?: FooterPopularCity['countryCode'];
};

export function FooterOfficesSettingsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const popularCitiesHydrated = useRef(false);
  const [popularCitySearch, setPopularCitySearch] = useState('');
  const [popularCities, setPopularCities] = useState<FooterPopularCityDraft[]>([]);
  const [editingOffice, setEditingOffice] = useState<ContactOffice | null>(null);
  const [officeEditorOpen, setOfficeEditorOpen] = useState(false);

  const popularCitiesQuery = useQuery({
    queryKey: ['admin', 'settings', 'footer-popular-cities'],
    queryFn: () => api.adminFooterPopularCities(),
  });

  const popularCityOptionsQuery = useQuery({
    queryKey: ['admin', 'settings', 'popular-city-search', popularCitySearch],
    queryFn: () =>
      api.adminListLocationCities({
        q: popularCitySearch.trim() || undefined,
        page: 1,
        pageSize: 30,
        status: 'ACTIVE',
      }),
  });

  const contactOfficesQuery = useQuery({
    queryKey: ['admin', 'settings', 'contact-offices'],
    queryFn: () => api.adminContactOffices(),
  });

  useEffect(() => {
    if (!popularCitiesQuery.data || popularCitiesHydrated.current) return;
    setPopularCities(popularCitiesQuery.data.items);
    popularCitiesHydrated.current = true;
  }, [popularCitiesQuery.data]);

  const officeForm = useContactOfficeForm(editingOffice);

  const popularCitiesMutation = useMutation({
    mutationFn: (items: FooterPopularCityDraft[]) =>
      api.updateAdminFooterPopularCities({
        cityIds: items.map((item) => item.cityId),
      }),
    onSuccess: async (response) => {
      setPopularCities(response.items);
      popularCitiesHydrated.current = true;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'settings', 'footer-popular-cities'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'settings'] }),
      ]);
      toast({ tone: 'success', title: 'Popular cities updated' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not update popular cities',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const saveContactOfficeMutation = useMutation({
    mutationFn: (values: ContactOfficeFormValues) => {
      const payload = {
        ...values,
        title: values.title.trim(),
        officeTypeLabel: values.officeTypeLabel?.trim() || null,
        description: values.description?.trim() || null,
        addressLine1: values.addressLine1.trim(),
        addressLine2: values.addressLine2?.trim() || null,
        city: values.city.trim(),
        state: values.state?.trim() || null,
        postalCode: values.postalCode?.trim() || null,
        country: values.country.trim(),
        phone: values.phone?.trim() || null,
        mapUrl: values.mapUrl.trim() || null,
      };

      return editingOffice
        ? api.updateAdminContactOffice(editingOffice.id, payload)
        : api.createAdminContactOffice(payload);
    },
    onSuccess: async () => {
      setOfficeEditorOpen(false);
      setEditingOffice(null);
      officeForm.reset(EMPTY_CONTACT_OFFICE_FORM);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'settings', 'contact-offices'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'settings'] }),
      ]);
      toast({ tone: 'success', title: editingOffice ? 'Office updated' : 'Office created' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: editingOffice ? 'Could not update office' : 'Could not create office',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const deleteContactOfficeMutation = useMutation({
    mutationFn: (id: string) => api.deleteAdminContactOffice(id),
    onSuccess: async () => {
      if (editingOffice) {
        setEditingOffice(null);
        setOfficeEditorOpen(false);
        officeForm.reset(EMPTY_CONTACT_OFFICE_FORM);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'settings', 'contact-offices'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'settings'] }),
      ]);
      toast({ tone: 'success', title: 'Office deleted' });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not delete office',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const popularCitiesDirty = useMemo(() => {
    const current = popularCitiesQuery.data?.items ?? [];
    return JSON.stringify(current) !== JSON.stringify(popularCities);
  }, [popularCities, popularCitiesQuery.data?.items]);

  if (popularCitiesQuery.isLoading || contactOfficesQuery.isLoading) {
    return <LogoLoader label="Loading footer and office settings…" className="py-16" />;
  }

  const selectedPopularCityIds = new Set(popularCities.map((item) => item.cityId));
  const popularCityOptions = popularCityOptionsQuery.data?.items ?? [];
  const offices = contactOfficesQuery.data?.items ?? [];
  const activeOffices = offices.filter((office) => office.isActive);

  return (
    <div className="space-y-6">
      <div>
        <p className="admin-section-title">Footer & Offices</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Footer shortcuts and office cards</h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-500">
          Manage the cities shown in the public footer and the office cards displayed on the Contact page. Footer city order and office CRUD keep their dedicated actions.
        </p>
      </div>

      <AdminPanel title="Popular cities" eyebrow="Footer shortcuts" actions={<AdminStatusBadge label={popularCitiesDirty ? 'Unsaved order' : 'Saved'} tone={popularCitiesDirty ? 'warning' : 'success'} />}>
        <div className="space-y-5">
          <div className="max-w-xl">
            <p className="mb-2 text-sm text-slate-500">Search active cities and add them to the footer shortcut list.</p>
            <SearchableLocationField
              value={popularCitySearch}
              onValueChange={setPopularCitySearch}
              options={
                popularCityOptions.filter((item) => !selectedPopularCityIds.has(item.id)) as SearchableLocationOption[]
              }
              onSelect={(option) => {
                if (selectedPopularCityIds.has(option.id)) return;
                setPopularCities((current) => [
                  ...current,
                  {
                    id: `draft-${option.id}`,
                    cityId: option.id,
                    cityName: option.name,
                    sortOrder: current.length,
                  },
                ]);
                setPopularCitySearch('');
              }}
              placeholder="Search Jaipur, Goa, Udaipur…"
              emptyMessage="No city found"
            />
          </div>

          {popularCities.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-500">
              No footer cities selected yet.
            </div>
          ) : (
            <div className="space-y-3">
              {popularCities.map((item, index) => (
                <div
                  key={`${item.id}-${item.cityId}`}
                  className="flex flex-wrap items-center gap-3 rounded-[10px] border border-slate-200 bg-slate-50/80 px-4 py-3"
                >
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-500">
                    #{index + 1}
                  </span>
                  <span className="font-semibold text-slate-950">{item.cityName}</span>
                  <div className="ml-auto flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-500 hover:border-slate-300 hover:text-slate-700"
                      disabled={index === 0}
                      onClick={() =>
                        setPopularCities((current) => moveSortableItem(current, index, index - 1))
                      }
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-500 hover:border-slate-300 hover:text-slate-700"
                      disabled={index === popularCities.length - 1}
                      onClick={() =>
                        setPopularCities((current) => moveSortableItem(current, index, index + 1))
                      }
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="rounded-full border border-rose-200 px-2 py-0.5 text-xs text-rose-600 hover:border-rose-300"
                      onClick={() =>
                        setPopularCities((current) =>
                          current
                            .filter((candidate) => candidate.cityId !== item.cityId)
                            .map((candidate, candidateIndex) => ({
                              ...candidate,
                              sortOrder: candidateIndex,
                            })),
                        )
                      }
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="admin-btn-primary"
              disabled={!popularCitiesDirty || popularCitiesMutation.isPending}
              onClick={() => popularCitiesMutation.mutate(popularCities)}
            >
              <AdminIcon name="checkCircle" className="h-4 w-4" />
              {popularCitiesMutation.isPending ? 'Saving cities…' : 'Save city order'}
            </button>
            <button
              type="button"
              className="admin-btn-secondary"
              disabled={!popularCitiesDirty}
              onClick={() => setPopularCities(popularCitiesQuery.data?.items ?? [])}
            >
              Reset
            </button>
          </div>
        </div>
      </AdminPanel>

      <AdminPanel
        title="Office locations"
        eyebrow="Public Contact page"
        actions={
          <button
            type="button"
            className="admin-btn-primary"
            disabled={activeOffices.length >= MAX_ACTIVE_CONTACT_OFFICES && !editingOffice}
            onClick={() => {
              setEditingOffice(null);
              setOfficeEditorOpen(true);
            }}
          >
            <AdminIcon name="plus" className="h-4 w-4" />
            Add office
          </button>
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <AdminStatusBadge
            label={`${activeOffices.length}/${MAX_ACTIVE_CONTACT_OFFICES} active`}
            tone={activeOffices.length >= MAX_ACTIVE_CONTACT_OFFICES ? 'warning' : 'success'}
          />
          <span>Only active offices appear on the public Contact page. Keep the list compact and map-ready.</span>
        </div>
        {offices.length === 0 ? (
          <div className="rounded-[10px] border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm text-slate-500">
            No offices configured yet.
          </div>
        ) : (
          <div className="space-y-3">
            {offices.map((office) => (
              <div
                key={office.id}
                className="rounded-[10px] border border-slate-200 bg-white px-4 py-4 shadow-[0_18px_40px_-32px_rgba(15,23,42,0.35)]"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <AdminStatusBadge
                    label={office.isActive ? 'Active' : 'Inactive'}
                    tone={office.isActive ? 'success' : 'warning'}
                  />
                  {office.isFeatured ? <AdminStatusBadge label="Featured" tone="info" /> : null}
                  {office.officeTypeLabel ? (
                    <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                      {office.officeTypeLabel}
                    </span>
                  ) : null}
                  <span className="font-semibold text-slate-950">{office.title}</span>
                  <span className="text-sm text-slate-500">
                    {[office.city, office.state, office.country].filter(Boolean).join(', ')}
                  </span>
                  <span className="ml-auto rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">
                    Order {office.sortOrder}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {[office.addressLine1, office.addressLine2, office.city, office.state, office.postalCode, office.country]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                {office.description ? (
                  <p className="mt-2 text-sm leading-6 text-slate-500">{office.description}</p>
                ) : null}
                {office.phone ? (
                  <p className="mt-2 text-sm font-semibold text-slate-700">{office.phone}</p>
                ) : null}
                {office.mapUrl ? (
                  <a
                    href={office.mapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex text-sm font-semibold text-slate-700 underline decoration-slate-300 underline-offset-4"
                  >
                    Open map link
                  </a>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={() => {
                      setEditingOffice(office);
                      setOfficeEditorOpen(true);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="rounded-[10px] border border-rose-200 bg-white px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
                    disabled={deleteContactOfficeMutation.isPending}
                    onClick={() => deleteContactOfficeMutation.mutate(office.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </AdminPanel>

      {officeEditorOpen ? (
        <OfficeEditorModal
          office={editingOffice}
          form={officeForm}
          pending={saveContactOfficeMutation.isPending}
          onClose={() => {
            setOfficeEditorOpen(false);
            setEditingOffice(null);
          }}
          onSubmit={(values) => saveContactOfficeMutation.mutate(values)}
        />
      ) : null}
    </div>
  );
}

function moveSortableItem<T extends { sortOrder: number }>(
  items: T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  if (toIndex < 0 || toIndex >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) return items;
  next.splice(toIndex, 0, moved);
  return next.map((item, index) => ({ ...item, sortOrder: index }));
}
