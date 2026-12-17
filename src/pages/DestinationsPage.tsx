// Developed by Builtify.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminVenueSummary } from '@vomp/types';
import { api } from '@vomp/sdk';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  AdminEmptyState,
  AdminFilterBar,
  AdminFilterField,
  AdminIcon,
  AdminMetricCard,
  AdminModalShell,
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  AdminStatusBadge,
} from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import {
  buildAdminDestinationSummaries,
  filterAdminDestinations,
  type AdminDestinationSummary,
} from '@/lib/destination-summary';
import { toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

async function fetchAllAdminVenues(): Promise<AdminVenueSummary[]> {
  const first = await api.adminListVenues({ page: 1, pageSize: PAGE_SIZE, sort: 'name_asc' });
  const byId = new Map<string, AdminVenueSummary>();
  first.items.forEach((venue) => byId.set(venue.id, venue));

  const totalPages = Math.min(Math.ceil(first.total / PAGE_SIZE), MAX_PAGES);
  if (totalPages > 1) {
    const rest = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, index) =>
        api.adminListVenues({ page: index + 2, pageSize: PAGE_SIZE, sort: 'name_asc' }),
      ),
    );
    rest.forEach((page) => page.items.forEach((venue) => byId.set(venue.id, venue)));
  }

  return [...byId.values()];
}

function statusTone(status: AdminVenueSummary['status']): 'success' | 'default' | 'warning' {
  if (status === 'PUBLISHED') return 'success';
  if (status === 'ARCHIVED') return 'warning';
  return 'default';
}

function statusLabel(status: AdminVenueSummary['status']): string {
  if (status === 'PUBLISHED') return 'Published';
  if (status === 'ARCHIVED') return 'Archived';
  return 'Draft';
}

function destinationSubtitle(destination: AdminDestinationSummary): string {
  return [destination.stateName, destination.countryName].filter(Boolean).join(', ');
}

function destinationFacts(destination: AdminDestinationSummary): string[] {
  const facts: string[] = [];
  if (destination.venueTypes.length > 0) {
    facts.push(
      destination.venueTypes.length > 3
        ? `${destination.venueTypes.slice(0, 3).join(', ')} +${destination.venueTypes.length - 3} more`
        : destination.venueTypes.join(', '),
    );
  }
  if (destination.localityCount > 0) {
    facts.push(
      `${destination.localityCount} ${destination.localityCount === 1 ? 'locality' : 'localities'}`,
    );
  }
  if (destination.capacityMin > 0 && destination.capacityMax > 0) {
    facts.push(
      `${destination.capacityMin.toLocaleString('en-IN')}–${destination.capacityMax.toLocaleString('en-IN')} guests`,
    );
  }
  return facts;
}

export function DestinationsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminDestinationSummary | null>(null);

  const venuesQuery = useQuery({
    queryKey: ['admin', 'destinations', 'venues'],
    queryFn: fetchAllAdminVenues,
    staleTime: 60_000,
  });

  const deleteDestination = useMutation({
    mutationFn: async (destination: AdminDestinationSummary) => {
      const ids = destination.venues.map((venue) => venue.id);
      let deleted = 0;
      for (let index = 0; index < ids.length; index += 200) {
        const chunk = ids.slice(index, index + 200);
        const result = await api.adminBulkVenueAction({ ids: chunk, action: 'delete' });
        deleted += result.updatedCount;
      }
      return { deleted };
    },
    onSuccess: (result, destination) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'destinations'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'venues'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      setDeleteTarget(null);
      toast({
        tone: 'success',
        title: `${destination.city} destination deleted`,
        description: `${result.deleted} venue${result.deleted === 1 ? '' : 's'} permanently deleted.`,
      });
    },
    onError: (error) => {
      toast({
        tone: 'error',
        title: 'Could not delete destination',
        description: toErrorMessage(error, 'Please retry.'),
      });
    },
  });

  const venues = useMemo(() => venuesQuery.data ?? [], [venuesQuery.data]);
  const allDestinations = useMemo(() => buildAdminDestinationSummaries(venues), [venues]);
  const destinations = useMemo(
    () => filterAdminDestinations(allDestinations, search),
    [allDestinations, search],
  );

  const publishedVenues = useMemo(
    () => venues.filter((venue) => venue.status === 'PUBLISHED').length,
    [venues],
  );
  const unpublishedVenues = venues.length - publishedVenues;
  const countryCount = useMemo(
    () => new Set(allDestinations.map((destination) => destination.countryCode)).size,
    [allDestinations],
  );

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Venue operations"
        title="Destinations"
        description="Destinations are grouped automatically from your venue catalogue by city and state. Published destinations power the public /destinations directory."
        meta={
          venuesQuery.isFetching && !venuesQuery.isLoading ? (
            <span className="text-sm text-slate-500">Refreshing…</span>
          ) : null
        }
        actions={
          <>
            <Link to="/venues" className="admin-btn-secondary">
              <AdminIcon name="venue" className="h-4 w-4" />
              Venue inventory
            </Link>
            <Link to="/venues/new" className="admin-btn-primary">
              <AdminIcon name="plus" className="h-4 w-4" />
              Add venue
            </Link>
          </>
        }
      />

      {venuesQuery.isLoading ? (
        <LogoLoader label="Loading destinations…" className="py-16" />
      ) : venuesQuery.isError ? (
        <AdminPanel title="Destinations unavailable" eyebrow="Error">
          <AdminEmptyState
            illustration="/theme/illustrations/timeline.png"
            title="Could not load destinations"
            description={toErrorMessage(
              venuesQuery.error,
              'The venue catalogue could not be loaded. Please retry in a moment.',
            )}
            action={
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => void venuesQuery.refetch()}
              >
                Retry
              </button>
            }
          />
        </AdminPanel>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <AdminMetricCard
              label="Destinations"
              value={allDestinations.length.toLocaleString('en-IN')}
              icon="mapPin"
              tone="sky"
              footer={`${countryCount} ${countryCount === 1 ? 'country' : 'countries'} represented`}
            />
            <AdminMetricCard
              label="Venues mapped"
              value={venues.length.toLocaleString('en-IN')}
              icon="venue"
              footer="Every venue is automatically grouped by city"
            />
            <AdminMetricCard
              label="Published venues"
              value={publishedVenues.toLocaleString('en-IN')}
              icon="checkCircle"
              tone="emerald"
              footer="Visible on the public website and destinations page"
            />
            <AdminMetricCard
              label="Draft & archived"
              value={unpublishedVenues.toLocaleString('en-IN')}
              icon="edit"
              tone="amber"
              footer="Admin-only until published"
            />
          </div>

          <AdminFilterBar
            footer={
              <span className="text-xs text-slate-500">
                Showing {destinations.length} of {allDestinations.length} destinations built from{' '}
                {venues.length} venues.
              </span>
            }
          >
            <AdminFilterField label="Search destinations">
              <input
                type="search"
                className="admin-input"
                value={search}
                placeholder="Search city, state, country, or venue type"
                onChange={(event) => setSearch(event.target.value)}
              />
            </AdminFilterField>
          </AdminFilterBar>

          {allDestinations.length === 0 ? (
            <AdminPanel title="No destinations yet" eyebrow="Derived from venues">
              <AdminEmptyState
                illustration="/brand/vomp-logo.png"
                title="Add a venue to create the first destination"
                description="A destination appears automatically as soon as a venue has a city. Publish the venue to show it on the public destinations page."
                action={
                  <Link to="/venues/new" className="admin-btn-primary">
                    <AdminIcon name="plus" className="h-4 w-4" />
                    Add venue
                  </Link>
                }
              />
            </AdminPanel>
          ) : destinations.length === 0 ? (
            <AdminPanel title="No matching destinations" eyebrow="Search results">
              <AdminEmptyState
                illustration="/theme/illustrations/timeline.png"
                title="No destinations match your search"
                description="Try a different city, state, country, or venue type."
                action={
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={() => setSearch('')}
                  >
                    Clear search
                  </button>
                }
              />
            </AdminPanel>
          ) : (
            <div className="grid gap-5 xl:grid-cols-2">
              {destinations.map((destination) => {
                const facts = destinationFacts(destination);
                return (
                  <AdminPanel
                    key={destination.key}
                    eyebrow={destinationSubtitle(destination)}
                    title={destination.city}
                    actions={
                      <>
                        <AdminStatusBadge
                          label={`${destination.publishedVenues} published`}
                          tone={destination.publishedVenues > 0 ? 'success' : 'warning'}
                        />
                        {destination.averageRating !== null ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                            ★ {destination.averageRating.toFixed(1)}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          className="admin-btn-danger"
                          aria-label={`Delete destination ${destination.city}`}
                          onClick={() => setDeleteTarget(destination)}
                        >
                          <AdminIcon name="close" className="h-4 w-4" />
                          Delete
                        </button>
                      </>
                    }
                    className="h-full"
                  >
                    <div className="space-y-4">
                      <div className="flex gap-4">
                        {destination.imageUrl ? (
                          <img
                            src={destination.imageUrl}
                            alt={`${destination.city} venue`}
                            className="h-20 w-28 shrink-0 rounded-[10px] object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <span className="inline-flex h-20 w-28 shrink-0 items-center justify-center rounded-[10px] bg-[var(--gray-100)] text-slate-400">
                            <AdminIcon name="mapPin" className="h-6 w-6" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-800">
                            {destination.totalVenues}{' '}
                            {destination.totalVenues === 1 ? 'venue' : 'venues'} in this destination
                          </p>
                          {facts.length > 0 ? (
                            <p className="mt-1 text-xs leading-relaxed text-slate-500">
                              {facts.join(' · ')}
                            </p>
                          ) : null}
                          {destination.publishedVenues === 0 ? (
                            <p className="mt-1 text-xs leading-relaxed text-amber-700">
                              No published venues yet, so this city is hidden from the public
                              destinations directory.
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <ul className="divide-y divide-[var(--gray-150)] rounded-[10px] border border-[var(--gray-150)]">
                        {destination.venues.map((venue) => (
                          <li key={venue.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                            <div className="min-w-0">
                              <Link
                                to={`/venues/${venue.id}`}
                                className="block truncate text-sm font-medium text-slate-800 hover:text-[var(--accent)]"
                              >
                                {venue.name}
                              </Link>
                              <p className="mt-0.5 truncate text-xs text-slate-500">
                                {[venue.locality, venue.capacityMax > 0 ? `${venue.capacityMax.toLocaleString('en-IN')} guests` : null]
                                  .filter(Boolean)
                                  .join(' · ') || venue.slug}
                              </p>
                            </div>
                            <AdminStatusBadge
                              label={statusLabel(venue.status)}
                              tone={statusTone(venue.status)}
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </AdminPanel>
                );
              })}
            </div>
          )}
        </>
      )}

      {deleteTarget ? (
        <AdminModalShell
          title="Delete destination permanently?"
          eyebrow="Cannot be undone"
          subtitle={`${deleteTarget.city}${destinationSubtitle(deleteTarget) ? `, ${destinationSubtitle(deleteTarget)}` : ''} contains ${deleteTarget.totalVenues} venue${deleteTarget.totalVenues === 1 ? '' : 's'}.`}
          onClose={() => {
            if (!deleteDestination.isPending) setDeleteTarget(null);
          }}
          footer={
            <>
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={deleteDestination.isPending}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-danger disabled:cursor-not-allowed disabled:opacity-50"
                disabled={deleteDestination.isPending}
                onClick={() => deleteDestination.mutate(deleteTarget)}
              >
                {deleteDestination.isPending
                  ? 'Deleting…'
                  : `Delete ${deleteTarget.totalVenues} venue${deleteTarget.totalVenues === 1 ? '' : 's'} permanently`}
              </button>
            </>
          }
        >
          <div className="admin-alert-danger">
            Destinations are grouped from venues by city. Deleting this destination permanently
            deletes all {deleteTarget.totalVenues} venue{deleteTarget.totalVenues === 1 ? '' : 's'} in{' '}
            {deleteTarget.city}, along with their spaces, media links, and enquiry suggestions. The
            destination will disappear from admin and the public website. This action cannot be
            reversed.
          </div>
        </AdminModalShell>
      ) : null}
    </AdminPage>
  );
}
