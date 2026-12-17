// Developed by Builtify.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminVenueMediaItem, AdminVenueSummary } from '@vomp/types';
import { api } from '@vomp/sdk';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import {
  AdminEmptyState,
  AdminFilterBar,
  AdminFilterField,
  AdminIcon,
  AdminMetricCard,
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  AdminSidePanel,
  AdminStatusBadge,
  AdminTableCell,
  AdminTableHeadCell,
  AdminTableShell,
} from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { toErrorMessage } from '@/lib/errors';
import { uploadToPresignedUrl } from '@/lib/upload';

const MAX_VENUE_MEDIA_ITEMS = 50;

type VenueStatusFilter = '' | 'ARCHIVED' | 'DRAFT' | 'PUBLISHED';

export function ImmersiveToursPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [city, setCity] = useState(searchParams.get('city') ?? '');
  const [status, setStatus] = useState<VenueStatusFilter>(
    (searchParams.get('status') as VenueStatusFilter | null) ?? '',
  );
  const [page, setPage] = useState(Number(searchParams.get('page') ?? '1') || 1);
  const [pageSize] = useState(12);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const venuesQuery = useQuery({
    queryKey: ['admin', 'immersive-tours', { city, page, pageSize, q, status }],
    queryFn: () =>
      api.adminListVenues({
        page,
        pageSize,
        q: q.trim() || undefined,
        city: city.trim() || undefined,
        sort: 'recent',
        status: status || undefined,
      }),
  });

  const venueItems = useMemo(() => venuesQuery.data?.items ?? [], [venuesQuery.data?.items]);
  const selectedVenueParam = searchParams.get('venue');
  const selectedVenueId = selectedVenueParam ?? venueItems[0]?.id ?? null;
  const selectedVenue = venueItems.find((item) => item.id === selectedVenueId) ?? null;

  useEffect(() => {
    if (selectedVenueParam || !venueItems[0]?.id) return;
    const next = new URLSearchParams(searchParams);
    next.set('venue', venueItems[0].id);
    setSearchParams(next, { replace: true });
  }, [searchParams, selectedVenueParam, setSearchParams, venueItems]);

  const venueMediaQuery = useQuery({
    queryKey: ['admin', 'immersive-tour-media', selectedVenueId],
    queryFn: () => api.adminListVenueMedia(selectedVenueId as string),
    enabled: Boolean(selectedVenueId),
  });

  const mediaItems = useMemo(
    () => venueMediaQuery.data?.items ?? [],
    [venueMediaQuery.data?.items],
  );
  const readyVideos = useMemo(
    () => mediaItems.filter((item) => item.kind === 'VIDEO' && item.state === 'READY'),
    [mediaItems],
  );
  const readyImages = useMemo(
    () => mediaItems.filter((item) => item.kind === 'IMAGE' && item.state === 'READY'),
    [mediaItems],
  );
  const venueMetrics = useMemo(() => {
    const publishedCount = venueItems.filter((item) => item.status === 'PUBLISHED').length;
    return {
      publishedCount,
      readyImagesCount: readyImages.length,
      readyVideosCount: readyVideos.length,
      totalCount: venuesQuery.data?.total ?? 0,
    };
  }, [readyImages.length, readyVideos.length, venueItems, venuesQuery.data?.total]);

  const uploadMedia = useMutation({
    mutationFn: async ({
      assignAsThumbnailForVideoId,
      file,
      kind,
    }: {
      assignAsThumbnailForVideoId?: string;
      file: File;
      kind: 'IMAGE' | 'VIDEO';
    }) => {
      if (!selectedVenueId) {
        throw new Error('Select a venue before uploading media.');
      }

      const presigned = await api.adminPresignMediaUpload({
        kind,
        contentType: file.type || (kind === 'VIDEO' ? 'video/mp4' : 'image/jpeg'),
        fileName: file.name,
        sizeBytes: file.size,
      });
      await uploadToPresignedUrl(file, {
        url: presigned.url,
        requiredHeaders: presigned.requiredHeaders,
      });
      const finalized = await api.adminFinalizeMediaUpload({ mediaId: presigned.mediaId });
      await api.adminAttachVenueMedia(selectedVenueId, { mediaId: presigned.mediaId });

      if (kind === 'IMAGE' && assignAsThumbnailForVideoId) {
        await api.adminSetVenueVideoThumbnail(selectedVenueId, assignAsThumbnailForVideoId, {
          thumbnailMediaId: finalized.id,
        });
      }

      return finalized;
    },
    onError: (error) => {
      setErrorMessage(toErrorMessage(error, 'Could not upload the immersive content.'));
    },
    onSuccess: async () => {
      setErrorMessage(null);
      await queryClient.invalidateQueries({
        queryKey: ['admin', 'immersive-tour-media', selectedVenueId],
      });
    },
  });

  const deleteVideo = useMutation({
    mutationFn: async (mediaId: string) => {
      if (!selectedVenueId) {
        throw new Error('Select a venue before deleting media.');
      }
      return api.adminDeleteVenueMedia(selectedVenueId, mediaId);
    },
    onError: (error) => {
      setErrorMessage(toErrorMessage(error, 'Could not remove the immersive video.'));
    },
    onSuccess: async () => {
      setErrorMessage(null);
      await queryClient.invalidateQueries({
        queryKey: ['admin', 'immersive-tour-media', selectedVenueId],
      });
    },
  });

  const setVideoThumbnail = useMutation({
    mutationFn: async ({
      mediaId,
      thumbnailMediaId,
    }: {
      mediaId: string;
      thumbnailMediaId: string | null;
    }) => {
      if (!selectedVenueId) {
        throw new Error('Select a venue before updating the thumbnail.');
      }
      return api.adminSetVenueVideoThumbnail(selectedVenueId, mediaId, {
        thumbnailMediaId,
      });
    },
    onError: (error) => {
      setErrorMessage(toErrorMessage(error, 'Could not update the immersive thumbnail.'));
    },
    onSuccess: async () => {
      setErrorMessage(null);
      await queryClient.invalidateQueries({
        queryKey: ['admin', 'immersive-tour-media', selectedVenueId],
      });
    },
  });

  const makePrimaryVideo = useMutation({
    mutationFn: async (mediaId: string) => {
      if (!selectedVenueId) {
        throw new Error('Select a venue before updating the live video.');
      }
      const nextOrder = [
        mediaId,
        ...mediaItems.filter((item) => item.id !== mediaId).map((item) => item.id),
      ];
      return api.adminReorderVenueMedia(selectedVenueId, { mediaIds: nextOrder });
    },
    onError: (error) => {
      setErrorMessage(toErrorMessage(error, 'Could not promote the immersive video.'));
    },
    onSuccess: async () => {
      setErrorMessage(null);
      await queryClient.invalidateQueries({
        queryKey: ['admin', 'immersive-tour-media', selectedVenueId],
      });
    },
  });

  const isBusy =
    uploadMedia.isPending ||
    deleteVideo.isPending ||
    setVideoThumbnail.isPending ||
    makePrimaryVideo.isPending;

  function handleSelectVenue(venueId: string): void {
    const next = new URLSearchParams(searchParams);
    next.set('venue', venueId);
    setSearchParams(next, { replace: true });
    setErrorMessage(null);
  }

  function handleApplyFilters(): void {
    const next = new URLSearchParams(searchParams);
    if (q.trim()) next.set('q', q.trim());
    else next.delete('q');
    if (city.trim()) next.set('city', city.trim());
    else next.delete('city');
    if (status) next.set('status', status);
    else next.delete('status');
    next.delete('page');
    setPage(1);
    setSearchParams(next, { replace: true });
  }

  function handleResetFilters(): void {
    const next = new URLSearchParams();
    const venueId = searchParams.get('venue');
    if (venueId) next.set('venue', venueId);
    setQ('');
    setCity('');
    setStatus('');
    setPage(1);
    setSearchParams(next, { replace: true });
  }

  function handleVideoUpload(fileList: FileList | null): void {
    const file = fileList?.[0];
    if (!file) return;
    if (mediaItems.length >= MAX_VENUE_MEDIA_ITEMS) {
      setErrorMessage(`This venue already has ${MAX_VENUE_MEDIA_ITEMS} media items. Remove one before uploading another video.`);
      return;
    }
    if (!file.type.startsWith('video/')) {
      setErrorMessage('This uploader accepts MP4 or WebM immersive-tour videos only.');
      return;
    }
    uploadMedia.mutate({ file, kind: 'VIDEO' });
  }

  function handleThumbnailUpload(fileList: FileList | null): void {
    const file = fileList?.[0];
    if (!file) return;
    if (mediaItems.length >= MAX_VENUE_MEDIA_ITEMS) {
      setErrorMessage(`This venue already has ${MAX_VENUE_MEDIA_ITEMS} media items. Remove one before uploading another image.`);
      return;
    }
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Upload a JPG, PNG, or WEBP image for the immersive thumbnail.');
      return;
    }
    uploadMedia.mutate({
      assignAsThumbnailForVideoId: readyVideos[0]?.id,
      file,
      kind: 'IMAGE',
    });
  }

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Content ops"
        title="Immersive tours"
        description="Manage the dedicated video content type used for the public “Real immersive tour” section. Upload videos, add thumbnail images, choose the live clip, and retire outdated content."
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminMetricCard
          label="Venues in current result"
          value={String(venueMetrics.totalCount)}
          icon="layers"
        />
        <AdminMetricCard
          label="Published venues"
          value={String(venueMetrics.publishedCount)}
          icon="checkCircle"
          tone="emerald"
        />
        <AdminMetricCard
          label="Ready immersive videos"
          value={String(venueMetrics.readyVideosCount)}
          icon="sparkles"
          tone="amber"
          footer="For the selected venue"
        />
        <AdminMetricCard
          label="Ready thumbnail images"
          value={String(venueMetrics.readyImagesCount)}
          icon="image"
          tone="sky"
          footer="For the selected venue"
        />
      </section>

      <AdminFilterBar
        footer={
          <>
            <button type="button" className="admin-btn-primary" onClick={handleApplyFilters}>
              Apply filters
            </button>
            <button type="button" className="admin-btn-secondary" onClick={handleResetFilters}>
              Reset
            </button>
          </>
        }
      >
        <AdminFilterField label="Search venues">
          <input
            className="admin-input"
            placeholder="Venue name or slug"
            value={q}
            onChange={(event) => setQ(event.target.value)}
          />
        </AdminFilterField>
        <AdminFilterField label="City">
          <input
            className="admin-input"
            placeholder="Bengaluru, Goa, Jaipur…"
            value={city}
            onChange={(event) => setCity(event.target.value)}
          />
        </AdminFilterField>
        <AdminFilterField label="Venue status">
          <select
            className="admin-select"
            value={status}
            onChange={(event) => setStatus(event.target.value as VenueStatusFilter)}
          >
            <option value="">All statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </AdminFilterField>
        <AdminFilterField label="Selected venue">
          <div className="admin-input flex items-center justify-between gap-3">
            <span className="truncate text-sm text-slate-700">
              {selectedVenue ? selectedVenue.name : 'Pick a venue from the list'}
            </span>
            {selectedVenue ? (
              <Link
                to={`/venues/${selectedVenue.id}`}
                className="text-sm font-semibold text-slate-600 transition hover:text-slate-950"
              >
                Open editor
              </Link>
            ) : null}
          </div>
        </AdminFilterField>
      </AdminFilterBar>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_360px]">
        <div className="space-y-6">
          <AdminPanel
            title="Venue immersive-tour library"
            eyebrow="Choose a venue"
            actions={
              venuesQuery.isFetching ? (
                <span className="text-sm text-slate-500">Refreshing…</span>
              ) : null
            }
          >
            {venuesQuery.isLoading ? (
              <LogoLoader label="Loading venues…" className="py-10" />
            ) : venueItems.length === 0 ? (
              <AdminEmptyState
                illustration="/brand/vomp-logo.png"
                title="No venues matched these filters"
                description="Try a broader city or venue search to continue managing immersive-tour content."
              />
            ) : (
              <AdminTableShell
                footer={
                  <div className="flex w-full items-center justify-between text-sm text-slate-500">
                    <span>
                      Showing {venueItems.length} of {venuesQuery.data?.total ?? venueItems.length}{' '}
                      venues
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="admin-btn-secondary"
                        disabled={page <= 1}
                        onClick={() => {
                          const nextPage = page - 1;
                          const next = new URLSearchParams(searchParams);
                          if (nextPage > 1) next.set('page', String(nextPage));
                          else next.delete('page');
                          setPage(nextPage);
                          setSearchParams(next, { replace: true });
                        }}
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        className="admin-btn-secondary"
                        disabled={page * pageSize >= (venuesQuery.data?.total ?? 0)}
                        onClick={() => {
                          const nextPage = page + 1;
                          const next = new URLSearchParams(searchParams);
                          next.set('page', String(nextPage));
                          setPage(nextPage);
                          setSearchParams(next, { replace: true });
                        }}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                }
              >
                <thead>
                  <tr>
                    <AdminTableHeadCell>Venue</AdminTableHeadCell>
                    <AdminTableHeadCell>Location</AdminTableHeadCell>
                    <AdminTableHeadCell>Status</AdminTableHeadCell>
                    <AdminTableHeadCell>Updated</AdminTableHeadCell>
                    <AdminTableHeadCell className="text-right">Action</AdminTableHeadCell>
                  </tr>
                </thead>
                <tbody>
                  {venueItems.map((venue) => (
                    <tr key={venue.id}>
                      <AdminTableCell>
                        <div className="space-y-1">
                          <div className="font-semibold text-slate-950">{venue.name}</div>
                          <div className="text-xs text-slate-500">{venue.slug}</div>
                        </div>
                      </AdminTableCell>
                      <AdminTableCell>
                        <div className="text-sm text-slate-700">
                          {venue.city}, {venue.stateName}
                        </div>
                      </AdminTableCell>
                      <AdminTableCell>
                        <AdminStatusBadge
                          label={venue.status}
                          tone={statusToneForVenue(venue)}
                        />
                      </AdminTableCell>
                      <AdminTableCell>
                        <div className="text-sm text-slate-600">
                          {formatAdminDate(venue.updatedAt)}
                        </div>
                      </AdminTableCell>
                      <AdminTableCell className="text-right">
                        <button
                          type="button"
                          className={
                            selectedVenueId === venue.id
                              ? 'admin-btn-primary'
                              : 'admin-btn-secondary'
                          }
                          onClick={() => handleSelectVenue(venue.id)}
                        >
                          {selectedVenueId === venue.id ? 'Managing' : 'Manage'}
                        </button>
                      </AdminTableCell>
                    </tr>
                  ))}
                </tbody>
              </AdminTableShell>
            )}
          </AdminPanel>

          <AdminPanel
            title={
              selectedVenue
                ? `Immersive content for ${selectedVenue.name}`
                : 'Immersive content'
            }
            eyebrow="Dedicated video content type"
          >
            <p className="mb-5 max-w-3xl text-sm leading-6 text-slate-500">
              This screen controls the exact video and thumbnail assets that power the public
              immersive-tour section.
            </p>

            {!selectedVenue ? (
              <p className="text-sm text-slate-500">
                Select a venue from the list above to add, update, or delete immersive content.
              </p>
            ) : venueMediaQuery.isLoading ? (
              <LogoLoader label="Loading immersive content…" className="py-10" />
            ) : (
              <div className="space-y-6">
                {errorMessage ? (
                  <div className="rounded-[12px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                    {errorMessage}
                  </div>
                ) : null}

                <div className="grid gap-6 xl:grid-cols-2">
                  <div className="rounded-[12px] border border-slate-200 bg-slate-50 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="admin-section-title">Upload immersive video</p>
                        <h3 className="mt-1 text-lg font-semibold text-slate-950">
                          Add or refresh the live tour clip
                        </h3>
                      </div>
                      <span className="badge-info">MP4 / WebM</span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      Upload one polished walkthrough video at a time. The first ready video is
                      used on the public venue page until you promote another clip.
                    </p>
                    <label className="mt-5 flex cursor-pointer items-center justify-center rounded-[12px] border border-dashed border-slate-300 bg-white px-4 py-10 text-center transition hover:border-slate-400">
                      <input
                        type="file"
                        accept="video/mp4,video/webm"
                        className="sr-only"
                        disabled={!selectedVenueId || isBusy}
                        onChange={(event) => {
                          handleVideoUpload(event.currentTarget.files);
                          event.currentTarget.value = '';
                        }}
                      />
                      <span className="space-y-2">
                        <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-[9px] bg-[var(--accent)] text-white shadow-[var(--shadow-accent)]">
                          <AdminIcon name="sparkles" className="h-5 w-5" />
                        </span>
                        <span className="block text-sm font-semibold text-slate-950">
                          Upload immersive tour video
                        </span>
                        <span className="block text-xs text-slate-500">
                          Up to 100 MB. The public section appears only when a ready video exists.
                        </span>
                      </span>
                    </label>
                  </div>

                  <div className="rounded-[12px] border border-slate-200 bg-slate-50 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="admin-section-title">Upload thumbnail image</p>
                        <h3 className="mt-1 text-lg font-semibold text-slate-950">
                          Add a dedicated poster frame
                        </h3>
                      </div>
                      <span className="badge-muted">JPG / PNG / WEBP</span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      Upload a custom thumbnail image. If a live immersive video already exists,
                      the newly uploaded image is also assigned as its thumbnail automatically.
                    </p>
                    <label className="mt-5 flex cursor-pointer items-center justify-center rounded-[12px] border border-dashed border-slate-300 bg-white px-4 py-10 text-center transition hover:border-slate-400">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={!selectedVenueId || isBusy}
                        onChange={(event) => {
                          handleThumbnailUpload(event.currentTarget.files);
                          event.currentTarget.value = '';
                        }}
                      />
                      <span className="space-y-2">
                        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-600 text-white">
                          <AdminIcon name="image" className="h-5 w-5" />
                        </span>
                        <span className="block text-sm font-semibold text-slate-950">
                          Upload thumbnail image
                        </span>
                        <span className="block text-xs text-slate-500">
                          Adds to the venue image library and can be selected again later.
                        </span>
                      </span>
                    </label>
                  </div>
                </div>

                {readyVideos.length ? (
                  <div className="space-y-4">
                    {readyVideos.map((video, index) => (
                      <article
                        key={video.id}
                        className="rounded-[12px] border border-slate-200 bg-white p-5"
                      >
                        <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
                          <div className="overflow-hidden rounded-[12px] bg-slate-950">
                            {video.thumbnailUrl ? (
                              <img
                                src={video.thumbnailUrl}
                                alt={video.fileName ?? `Immersive thumbnail ${index + 1}`}
                                className="h-56 w-full object-cover"
                              />
                            ) : (
                              <video
                                src={video.url ?? undefined}
                                controls
                                className="h-56 w-full object-cover"
                              />
                            )}
                          </div>

                          <div className="space-y-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <AdminStatusBadge
                                label={index === 0 ? 'Live on public page' : 'Ready video'}
                                tone={index === 0 ? 'success' : 'info'}
                              />
                              <AdminStatusBadge
                                label={
                                  video.thumbnailUrl
                                    ? 'Custom thumbnail assigned'
                                    : 'Thumbnail pending'
                                }
                                tone={video.thumbnailUrl ? 'success' : 'warning'}
                              />
                            </div>

                            <div>
                              <h3 className="text-lg font-semibold text-slate-950">
                                {video.fileName ?? `Immersive video ${index + 1}`}
                              </h3>
                              <p className="mt-1 text-sm leading-6 text-slate-500">
                                Clicking the public thumbnail opens this clip inline on the venue
                                detail page.
                              </p>
                            </div>

                            <div className="flex flex-wrap gap-3">
                              {index !== 0 ? (
                                <button
                                  type="button"
                                  className="admin-btn-primary"
                                  disabled={isBusy}
                                  onClick={() => makePrimaryVideo.mutate(video.id)}
                                >
                                  Make live video
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="admin-btn-secondary"
                                disabled={isBusy}
                                onClick={() =>
                                  setVideoThumbnail.mutate({
                                    mediaId: video.id,
                                    thumbnailMediaId: null,
                                  })
                                }
                              >
                                Clear thumbnail
                              </button>
                              <button
                                type="button"
                                className="admin-btn-danger"
                                disabled={isBusy}
                                onClick={() => deleteVideo.mutate(video.id)}
                              >
                                Delete video
                              </button>
                            </div>

                            <div className="space-y-3">
                              <p className="admin-section-title">
                                Choose thumbnail from ready images
                              </p>
                              {readyImages.length ? (
                                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                                  {readyImages.map((image) => {
                                    const preview = image.thumbnailUrl ?? image.url;
                                    if (!preview) return null;
                                    const isSelected =
                                      image.id === findThumbnailImageId(video, readyImages);
                                    return (
                                      <button
                                        key={image.id}
                                        type="button"
                                        className={[
                                          'overflow-hidden rounded-[10px] border bg-slate-50 transition',
                                          isSelected
                                            ? 'border-slate-950 ring-2 ring-slate-200'
                                            : 'border-slate-200 hover:border-slate-400',
                                        ].join(' ')}
                                        disabled={isBusy}
                                        onClick={() =>
                                          setVideoThumbnail.mutate({
                                            mediaId: video.id,
                                            thumbnailMediaId: image.id,
                                          })
                                        }
                                      >
                                        <img
                                          src={preview}
                                          alt={image.fileName ?? 'Venue thumbnail'}
                                          className="h-24 w-full object-cover"
                                        />
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : (
                                <p className="text-sm text-slate-500">
                                  Upload at least one venue image here or from the venue editor to
                                  assign a polished thumbnail.
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <AdminEmptyState
                    illustration="/brand/vomp-logo.png"
                    title="No immersive-tour video yet"
                    description="Upload a video above to enable the public “Real immersive tour” section for this venue."
                  />
                )}
              </div>
            )}
          </AdminPanel>
        </div>

        <AdminSidePanel
          title="Operator guide"
          description="Use this standalone section when the team only needs to manage public immersive-tour content without opening the full venue editor."
        >
          <div className="rounded-[12px] border border-slate-200 bg-slate-50 p-4">
            <p className="admin-section-title">Recommended flow</p>
            <ol className="mt-3 space-y-3 text-sm leading-6 text-slate-600">
              <li>1. Choose the venue you want to update.</li>
              <li>2. Upload a polished MP4 or WebM walkthrough video.</li>
              <li>3. Upload or assign a thumbnail image for the teaser frame.</li>
              <li>4. Promote the clip you want live on the public page.</li>
            </ol>
          </div>

          <div className="rounded-[12px] border border-slate-200 bg-white p-4">
            <p className="admin-section-title">Public behavior</p>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              The “Real immersive tour” section appears only when at least one ready video exists.
              If the venue has no video, the section stays hidden automatically.
            </p>
          </div>

          {selectedVenue ? (
            <div className="rounded-[12px] border border-slate-200 bg-white p-4">
              <p className="admin-section-title">Selected venue</p>
              <h3 className="mt-2 text-lg font-semibold text-slate-950">
                {selectedVenue.name}
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                {selectedVenue.city}, {selectedVenue.stateName}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <AdminStatusBadge
                  label={selectedVenue.status}
                  tone={statusToneForVenue(selectedVenue)}
                />
                {readyVideos.length ? (
                  <AdminStatusBadge label="Immersive live" tone="success" />
                ) : (
                  <AdminStatusBadge label="Immersive hidden" tone="warning" />
                )}
              </div>
              <Link
                to={`/venues/${selectedVenue.id}`}
                className="admin-btn-secondary mt-4 inline-flex"
              >
                Open full venue editor
              </Link>
            </div>
          ) : null}
        </AdminSidePanel>
      </div>
    </AdminPage>
  );
}

function findThumbnailImageId(
  video: AdminVenueMediaItem,
  imageItems: AdminVenueMediaItem[],
): string | null {
  if (!video.thumbnailUrl) return null;
  return (
    imageItems.find(
      (item) => item.thumbnailUrl === video.thumbnailUrl || item.url === video.thumbnailUrl,
    )?.id ?? null
  );
}

function formatAdminDate(value: string): string {
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function statusToneForVenue(venue: AdminVenueSummary): 'default' | 'success' | 'warning' {
  if (venue.status === 'PUBLISHED') return 'success';
  if (venue.status === 'DRAFT') return 'warning';
  return 'default';
}
