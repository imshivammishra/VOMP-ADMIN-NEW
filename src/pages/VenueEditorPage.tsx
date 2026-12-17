// Developed by Builtify.

import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdminVenueCreate,
  AdminVenueMediaItem,
  AdminVenueUpdate,
  VenueFilterOption,
  VenueFilterGroup,
} from '@vomp/types';
import { type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Controller, type FieldErrors, type Path, useFieldArray, useForm } from 'react-hook-form';
import {
  unstable_usePrompt as usePrompt,
  useBeforeUnload,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { z } from 'zod';
import { api } from '@vomp/sdk';

import {
  AdminField,
  AdminFormSection,
  AdminIcon,
  AdminModalShell,
  AdminPage,
  AdminPageHeader,
  SearchableLocationField,
  type SearchableLocationOption,
  AdminSidePanel,
  AdminStatusBadge,
} from '@/components/admin';
import { getProblemFieldErrors, toErrorMessage } from '@/lib/errors';
import { LogoLoader } from '@/components/logo-loader';
import { useToast } from '@/lib/toast';
import {
  MEDIA_UPLOAD_CONCURRENCY,
  runWithConcurrency,
  uploadToPresignedUrl,
} from '@/lib/upload';
import { removableVenueImageIds, reorderMediaById } from './venue-media-order';

const eventTypes = [
  'WEDDING',
  'BIRTHDAY',
  'CORPORATE',
  'ENGAGEMENT',
  'ANNIVERSARY',
  'CONFERENCE',
  'OTHER',
] as const;

const MAX_VENUE_MEDIA_ITEMS = 50;
const MAX_IMAGE_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_UPLOAD_BYTES = 100 * 1024 * 1024;

const optionalRating = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.coerce.number().min(0).max(5).optional(),
);

const optionalSortOrder = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.coerce.number().int().min(0).max(1000).optional(),
);

const optionalPositiveInt = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.coerce.number().int().min(1).max(100000).optional(),
);

const requiredLocationId = z.string().uuid('Select a valid location option');

const optionalLocationId = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().uuid().optional(),
);

const venueFormSchema = z.object({
  name: z.string().min(2, 'Name is required').max(200),
  slug: z
    .string()
    .min(3)
    .max(160)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens'),
  locationCountryId: requiredLocationId,
  locationStateId: requiredLocationId,
  locationCityId: requiredLocationId,
  locationLocalityId: optionalLocationId,
  postalCode: z.string().trim().min(3, 'Pincode is required').max(16),
  venueType: z.string().max(120).optional(),
  rating: optionalRating,
  reviewLabel: z.string().max(120).optional(),
  rooms: optionalPositiveInt,
  parking: z.string().max(160).optional(),
  foodPreference: z.string().max(120).optional(),
  venueAreas: z.array(z.string().min(1).max(120)).default([]),
  facilities: z.array(z.string().min(1).max(120)).default([]),
  tags: z.array(z.string().min(1).max(120)).default([]),
  badges: z.array(z.string().min(1).max(120)).default([]),
  isPartner: z.boolean().default(false),
  showOnHome: z.boolean().default(false),
  homeSortOrder: optionalSortOrder,
  summary: z.string().max(500).optional(),
  addressLine: z.string().min(5, 'Address is required').max(300),
  description: z.string().min(10, 'At least 10 characters').max(5000),
  priceDisplay: z.string().min(1, 'Internal price guidance is required').max(80),
  capacityMin: z.coerce.number().int().min(1),
  capacityMax: z.coerce.number().int().min(1),
  eventTypes: z.array(z.enum(eventTypes)).min(1, 'Pick at least one event type'),
  amenities: z.array(z.string().min(1).max(120)).default([]),
  spaces: z
    .array(
      z.object({
        name: z.string().trim().min(1, 'Name is required').max(160),
        kind: z.enum(['INDOOR', 'OUTDOOR', 'POOLSIDE', 'TERRACE', 'LAWN', 'OTHER']),
        capacitySeating: z.preprocess(
          (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
          z.coerce.number().int().min(1).nullable(),
        ),
        capacityFloating: z.preprocess(
          (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
          z.coerce.number().int().min(1).nullable(),
        ),
        minCapacity: z.preprocess(
          (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
          z.coerce.number().int().min(1).nullable(),
        ),
        description: z.preprocess(
          (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
          z.string().max(500).nullable(),
        ),
        isActive: z.boolean().default(true),
      }),
    )
    .default([]),
  policies: z.string().max(5000).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
});

type VenueForm = z.infer<typeof venueFormSchema>;

const venueErrorFieldOrder: Path<VenueForm>[] = [
  'name',
  'slug',
  'locationCountryId',
  'postalCode',
  'locationStateId',
  'locationCityId',
  'locationLocalityId',
  'venueType',
  'rating',
  'reviewLabel',
  'rooms',
  'parking',
  'foodPreference',
  'addressLine',
  'summary',
  'description',
  'priceDisplay',
  'capacityMin',
  'capacityMax',
  'eventTypes',
  'policies',
];

type StarRatingInputProps = {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
};

// Half-step star rating picker. Hovering the left half of a star previews the
// .5 value, the right half previews the integer. Clicking commits the preview.
// Pressing the active value again clears the rating.
function StarRatingInput({ value, onChange }: StarRatingInputProps): JSX.Element {
  const [hover, setHover] = useState<number | null>(null);
  const display = hover ?? value ?? 0;
  const commit = (next: number): void => {
    if (value !== undefined && Math.abs(value - next) < 0.01) {
      onChange(undefined);
    } else {
      onChange(next);
    }
  };
  return (
    <div className="flex items-center gap-3" onMouseLeave={() => setHover(null)}>
      <div className="flex items-center" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((star) => {
          const halfValue = star - 0.5;
          const fullValue = star;
          const halfActive = display >= halfValue;
          const fullActive = display >= fullValue;
          return (
            <div key={star} className="relative h-8 w-8">
              <svg
                viewBox="0 0 24 24"
                className="absolute inset-0 h-8 w-8 text-slate-200"
                fill="currentColor"
                aria-hidden
              >
                <path d="M12 2.6l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.66l-5.9 3.11 1.13-6.57L2.45 9.54l6.6-.96L12 2.6z" />
              </svg>
              {fullActive ? (
                <svg
                  viewBox="0 0 24 24"
                  className="absolute inset-0 h-8 w-8 text-amber-400"
                  fill="currentColor"
                  aria-hidden
                >
                  <path d="M12 2.6l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.66l-5.9 3.11 1.13-6.57L2.45 9.54l6.6-.96L12 2.6z" />
                </svg>
              ) : halfActive ? (
                <svg
                  viewBox="0 0 24 24"
                  className="absolute inset-0 h-8 w-8 text-amber-400"
                  fill="currentColor"
                  aria-hidden
                  style={{ clipPath: 'inset(0 50% 0 0)' }}
                >
                  <path d="M12 2.6l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.66l-5.9 3.11 1.13-6.57L2.45 9.54l6.6-.96L12 2.6z" />
                </svg>
              ) : null}
              <button
                type="button"
                role="radio"
                aria-checked={value === halfValue}
                aria-label={`${halfValue} stars`}
                title={`${halfValue} stars`}
                onMouseEnter={() => setHover(halfValue)}
                onClick={() => commit(halfValue)}
                className="absolute inset-y-0 left-0 w-1/2 cursor-pointer"
              />
              <button
                type="button"
                role="radio"
                aria-checked={value === fullValue}
                aria-label={`${fullValue} stars`}
                title={`${fullValue} stars`}
                onMouseEnter={() => setHover(fullValue)}
                onClick={() => commit(fullValue)}
                className="absolute inset-y-0 right-0 w-1/2 cursor-pointer"
              />
            </div>
          );
        })}
      </div>
      <span className="text-sm font-medium text-slate-700">
        {value === undefined ? 'Not rated' : `${value.toFixed(1)} / 5`}
      </span>
      {value !== undefined ? (
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className="text-xs font-medium text-slate-500 hover:text-slate-700 underline"
        >
          Clear
        </button>
      ) : null}
    </div>
  );
}

function trimOrUndefined(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function extractRoomCount(value: string | null | undefined): number | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;

  const matches = [...trimmed.matchAll(/\d[\d,]*/g)]
    .map((match) => parseInt(match[0].replace(/,/g, ''), 10))
    .filter((candidate) => Number.isFinite(candidate) && candidate > 0);

  if (matches.length === 0) return undefined;
  return Math.max(...matches);
}

function CustomAmenityAdder({ onAdd }: { onAdd: (value: string) => void }): JSX.Element {
  const [value, setValue] = useState('');
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <input
        className="admin-input max-w-xs"
        placeholder="Add custom amenity (e.g. Sound system)"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            onAdd(value);
            setValue('');
          }
        }}
      />
      <button
        type="button"
        className="admin-btn-secondary text-xs"
        onClick={() => {
          onAdd(value);
          setValue('');
        }}
      >
        Add
      </button>
    </div>
  );
}

// When a stored value (e.g. on a legacy venue) doesn't match any predefined
// filter option, surface it as a non-active option so the dropdown still
// reflects the current saved value. Admins can then pick a canonical option
// to migrate the record.
function renderLegacyOption(
  current: string | undefined,
  options: ReadonlyArray<{ label: string }>,
): JSX.Element | null {
  const value = current?.trim();
  if (!value) return null;
  if (options.some((option) => option.label === value)) return null;
  return (
    <option value={value}>
      {value} (legacy)
    </option>
  );
}

function slugifyVenueName(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

function formatLocationOptionLabel(option: SearchableLocationOption): string {
  if (option.postalCode) return `${option.name} (${option.postalCode})`;
  if (option.code) return `${option.name} (${option.code})`;
  return option.name;
}

export function VenueEditorPage(): JSX.Element {
  const params = useParams<{ id?: string }>();
  const isNew = !params.id || params.id === 'new';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const slugEditedRef = useRef(!isNew);
  const countryInputRef = useRef<HTMLInputElement | null>(null);
  const postalCodeInputRef = useRef<HTMLInputElement | null>(null);
  const stateInputRef = useRef<HTMLInputElement | null>(null);
  const cityInputRef = useRef<HTMLInputElement | null>(null);
  const localityInputRef = useRef<HTMLInputElement | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [draggedMediaId, setDraggedMediaId] = useState<string | null>(null);
  const [dropTargetMediaId, setDropTargetMediaId] = useState<string | null>(null);
  const [isRemoveAllImagesOpen, setIsRemoveAllImagesOpen] = useState(false);
  // Files chosen via the file picker are staged here so the operator can
  // review previews before committing the upload to the storage backend.
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<
    Array<{ id: string; url: string; name: string; size: number; kind: 'IMAGE' | 'VIDEO' }>
  >([]);

  useEffect(() => {
    return () => {
      pendingPreviews.forEach((preview) => URL.revokeObjectURL(preview.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearPending = (): void => {
    pendingPreviews.forEach((preview) => URL.revokeObjectURL(preview.url));
    setPendingPreviews([]);
    setPendingFiles([]);
  };

  const existing = useQuery({
    queryKey: ['admin', 'venue', params.id],
    queryFn: () => api.adminGetVenue(params.id as string),
    enabled: !isNew,
  });

  // Predefined venue attribute options are sourced from the admin filter
  // registry so the venue editor reflects the exact values managed in Admin ->
  // Venue filters, including internal-only groups such as ROOM_COUNT.
  const venueFilters = useQuery({
    queryKey: ['admin', 'venue-filter-options'],
    queryFn: () =>
      api.adminListVenueFilters({
        page: 1,
        pageSize: 100,
        includeInactive: true,
        sort: 'sort_order',
      }),
    staleTime: 5 * 60 * 1000,
  });

  const filterOptionsByGroup = useMemo(() => {
    const groups = new Map<VenueFilterGroup, VenueFilterOption[]>();
    for (const option of venueFilters.data?.items ?? []) {
      const bucket = groups.get(option.group) ?? [];
      bucket.push(option);
      groups.set(option.group, bucket);
    }
    for (const bucket of groups.values()) {
      bucket.sort((a, b) => a.sortOrder - b.sortOrder);
    }
    return groups;
  }, [venueFilters.data?.items]);

  const venueTypeOptions = filterOptionsByGroup.get('VENUE_TYPE') ?? [];
  const reviewLabelOptions = filterOptionsByGroup.get('REVIEW_LABEL') ?? [];
  const parkingOptions = filterOptionsByGroup.get('PARKING') ?? [];
  const tagOptions = filterOptionsByGroup.get('QUICK_FILTER') ?? [];
  const badgeOptions = filterOptionsByGroup.get('BADGE') ?? [];
  const foodPreferenceOptions = filterOptionsByGroup.get('FOOD_PREFERENCE') ?? [];
  const amenityOptions = filterOptionsByGroup.get('AMENITY') ?? [];
  const venueAreaLeafOptions = useMemo(
    () => (filterOptionsByGroup.get('VENUE_AREA') ?? []).filter((o) => !!o.parentLabel),
    [filterOptionsByGroup],
  );
  const facilityLeafOptions = useMemo(
    () => (filterOptionsByGroup.get('FACILITY') ?? []).filter((o) => !!o.parentLabel),
    [filterOptionsByGroup],
  );
  const venueAreasByParent = useMemo(() => {
    const map = new Map<string, typeof venueAreaLeafOptions>();
    for (const opt of venueAreaLeafOptions) {
      const parent = opt.parentLabel ?? 'Other';
      const bucket = map.get(parent) ?? [];
      bucket.push(opt);
      map.set(parent, bucket);
    }
    return map;
  }, [venueAreaLeafOptions]);
  const facilitiesByParent = useMemo(() => {
    const map = new Map<string, typeof facilityLeafOptions>();
    for (const opt of facilityLeafOptions) {
      const parent = opt.parentLabel ?? 'Other';
      const bucket = map.get(parent) ?? [];
      bucket.push(opt);
      map.set(parent, bucket);
    }
    return map;
  }, [facilityLeafOptions]);

  const venueMedia = useQuery({
    queryKey: ['admin', 'venue-media', params.id],
    queryFn: () => api.adminListVenueMedia(params.id as string),
    enabled: !isNew && !!params.id,
  });
  const mediaItems = useMemo(() => venueMedia.data?.items ?? [], [venueMedia.data?.items]);
  const videoMediaItems = useMemo(
    () => mediaItems.filter((item) => item.kind === 'VIDEO'),
    [mediaItems],
  );
  const imageMediaItems = useMemo(
    () => mediaItems.filter((item) => item.kind === 'IMAGE' && item.state === 'READY'),
    [mediaItems],
  );
  const removableImageIds = useMemo(() => removableVenueImageIds(mediaItems), [mediaItems]);
  const currentVenueMediaCount = mediaItems.length;
  const draggedMedia = useMemo(
    () => mediaItems.find((item) => item.id === draggedMediaId) ?? null,
    [draggedMediaId, mediaItems],
  );
  const dropTargetIndex = useMemo(
    () => mediaItems.findIndex((item) => item.id === dropTargetMediaId),
    [dropTargetMediaId, mediaItems],
  );

  const stageFiles = useCallback((files: File[]): void => {
    if (files.length === 0) return;
    const remainingSlots = MAX_VENUE_MEDIA_ITEMS - currentVenueMediaCount - pendingFiles.length;
    if (remainingSlots <= 0) {
      setMediaError(
        `This venue has reached the ${MAX_VENUE_MEDIA_ITEMS}-item media limit, including queued uploads. Remove an existing or queued item before adding more.`,
      );
      return;
    }
    if (files.length > remainingSlots) {
      setMediaError(
        `You can add ${remainingSlots} more ${remainingSlots === 1 ? 'item' : 'items'} to this venue. The per-venue limit is ${MAX_VENUE_MEDIA_ITEMS}.`,
      );
      return;
    }
    const oversizedImage = files.find(
      (f) => !f.type.startsWith('video/') && f.size > MAX_IMAGE_UPLOAD_BYTES,
    );
    if (oversizedImage) {
      setMediaError(`"${oversizedImage.name}" is over 15 MB. Images must be 15 MB or smaller.`);
      return;
    }
    const oversizedVideo = files.find(
      (f) => f.type.startsWith('video/') && f.size > MAX_VIDEO_UPLOAD_BYTES,
    );
    if (oversizedVideo) {
      setMediaError(`"${oversizedVideo.name}" is over 100 MB. Videos must be 100 MB or smaller.`);
      return;
    }
    setMediaError(null);
    const previews = files.map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      url: URL.createObjectURL(file),
      name: file.name,
      size: file.size,
      kind: file.type.startsWith('video/') ? ('VIDEO' as const) : ('IMAGE' as const),
    }));
    setPendingFiles((prev) => [...prev, ...files]);
    setPendingPreviews((prev) => [...prev, ...previews]);
  }, [currentVenueMediaCount, pendingFiles.length]);

  const removePending = (id: string): void => {
    setPendingPreviews((prev) => {
      const idx = prev.findIndex((preview) => preview.id === id);
      if (idx < 0) return prev;
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.url);
      setPendingFiles((filesPrev) => filesPrev.filter((_, fileIndex) => fileIndex !== idx));
      return prev.filter((p) => p.id !== id);
    });
  };

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    getValues,
    watch,
    control,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<VenueForm>({
    resolver: zodResolver(venueFormSchema),
    shouldFocusError: false,
    defaultValues: {
      status: 'DRAFT',
      capacityMin: 50,
      capacityMax: 200,
      eventTypes: ['WEDDING'],
      isPartner: false,
      showOnHome: false,
      tags: [],
      badges: [],
      venueAreas: [],
      facilities: [],
      amenities: [],
      spaces: [],
      locationCountryId: '',
      locationStateId: '',
      locationCityId: '',
      locationLocalityId: '',
      postalCode: '',
    },
  });

  const focusField = useCallback((fieldName: Path<VenueForm>): void => {
    const customTarget =
      fieldName === 'locationCountryId'
        ? countryInputRef.current
        : fieldName === 'postalCode'
          ? postalCodeInputRef.current
          : fieldName === 'locationStateId'
            ? stateInputRef.current
            : fieldName === 'locationCityId'
              ? cityInputRef.current
              : fieldName === 'locationLocalityId'
                ? localityInputRef.current
                : null;
    const target =
      customTarget ??
      document.querySelector<HTMLElement>(`[name="${fieldName}"]`) ??
      document.querySelector<HTMLElement>(`[data-field-name="${fieldName}"]`);

    if (!target) return;

    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      if ('focus' in target) {
        target.focus({ preventScroll: true });
      }
    }, 120);
  }, []);

  const focusFirstVenueError = useCallback(
    (
      sourceErrors:
        | FieldErrors<VenueForm>
        | Partial<Record<Path<VenueForm>, string[] | undefined>>,
    ): Path<VenueForm> | null => {
      const errorMap = sourceErrors as Record<string, unknown>;
      for (const fieldName of venueErrorFieldOrder) {
        const issue = errorMap[fieldName];
        if (!issue) continue;
        focusField(fieldName);
        return fieldName;
      }
      return null;
    },
    [focusField],
  );

  const spaceFields = useFieldArray({ control, name: 'spaces' });

  const selectedCountryId = watch('locationCountryId');
  const selectedStateId = watch('locationStateId');
  const selectedCityId = watch('locationCityId');
  const selectedLocalityId = watch('locationLocalityId');
  const selectedPostalCode = watch('postalCode');
  const selectedTags = watch('tags') ?? [];
  const selectedBadges = watch('badges') ?? [];
  const selectedVenueAreas = watch('venueAreas') ?? [];
  const selectedFacilities = watch('facilities') ?? [];
  const selectedAmenities = watch('amenities') ?? [];

  const toggleArrayValue = useCallback(
    (field: 'tags' | 'badges' | 'venueAreas' | 'facilities' | 'amenities', canonicalValue: string) => {
      const safe = (getValues(field) ?? []) as string[];
      const lc = canonicalValue.toLowerCase();
      // Case-insensitive match — removes any legacy slug variant; adds canonical label.
      const hasMatch = safe.some((item) => item.toLowerCase() === lc);
      const next = hasMatch
        ? safe.filter((item) => item.toLowerCase() !== lc)
        : [...safe, canonicalValue];
      setValue(field, next, { shouldDirty: true });
    },
    [getValues, setValue],
  );
  const normalizedPostalCode = selectedPostalCode?.trim() ?? '';
  const [countryQuery, setCountryQuery] = useState('');
  const [stateQuery, setStateQuery] = useState('');
  const [cityQuery, setCityQuery] = useState('');
  const [localityQuery, setLocalityQuery] = useState('');

  const locationOptions = useQuery({
    queryKey: ['admin', 'location-options', { selectedCountryId, selectedStateId, selectedCityId, normalizedPostalCode }],
    queryFn: () =>
      api.adminLocationOptions({
        countryId: selectedCountryId || undefined,
        stateId: selectedStateId || undefined,
        cityId: selectedCityId || undefined,
        postalCode: normalizedPostalCode || undefined,
        includeArchived: true,
      }),
    // Keep the previous data while the new query loads so that options arrays
    // never become empty mid-flight. Without this, validity effects fire on
    // the empty array and clear the selected city/locality, then the auto-fill
    // effects set them back, creating an infinite render loop.
    placeholderData: keepPreviousData,
  });

  const countryOptions = useMemo(
    () => locationOptions.data?.countries ?? [],
    [locationOptions.data?.countries],
  );
  const stateOptions = useMemo(
    () => locationOptions.data?.states ?? [],
    [locationOptions.data?.states],
  );
  const cityOptions = useMemo(
    () => locationOptions.data?.cities ?? [],
    [locationOptions.data?.cities],
  );
  const localityOptions = useMemo(
    () => locationOptions.data?.localities ?? [],
    [locationOptions.data?.localities],
  );
  const defaultCountryId = locationOptions.data?.defaultCountryId;

  const selectedCountryOption = useMemo(
    () => countryOptions.find((item) => item.id === selectedCountryId) ?? null,
    [countryOptions, selectedCountryId],
  );
  const selectedStateOption = useMemo(
    () => stateOptions.find((item) => item.id === selectedStateId) ?? null,
    [selectedStateId, stateOptions],
  );
  const selectedCityOption = useMemo(
    () => cityOptions.find((item) => item.id === selectedCityId) ?? null,
    [cityOptions, selectedCityId],
  );
  const selectedLocalityOption = useMemo(
    () => localityOptions.find((item) => item.id === selectedLocalityId) ?? null,
    [localityOptions, selectedLocalityId],
  );

  useEffect(() => {
    if (!existing.data) return;
    slugEditedRef.current = true;
    setCountryQuery(existing.data.countryName);
    setStateQuery(existing.data.stateName);
    setCityQuery(existing.data.city);
    setLocalityQuery(existing.data.locality ?? '');
    reset({
      name: existing.data.name,
      slug: existing.data.slug,
      locationCountryId: existing.data.locationCountryId,
      locationStateId: existing.data.locationStateId,
      locationCityId: existing.data.locationCityId,
      locationLocalityId: existing.data.locationLocalityId ?? '',
      postalCode: existing.data.postalCode ?? '',
      venueType: existing.data.venueType ?? '',
      rating: existing.data.rating ?? undefined,
      reviewLabel: existing.data.reviewLabel ?? '',
      rooms: extractRoomCount(existing.data.rooms),
      parking: existing.data.parking ?? '',
      foodPreference: existing.data.foodPreference ?? '',
      venueAreas: existing.data.venueAreas ?? [],
      facilities: existing.data.facilities ?? [],
      tags: existing.data.tags ?? [],
      badges: existing.data.badges ?? [],
      isPartner: existing.data.isPartner,
      showOnHome: existing.data.showOnHome,
      homeSortOrder: existing.data.homeSortOrder ?? undefined,
      summary: existing.data.summary ?? '',
      addressLine: existing.data.addressLine,
      description: existing.data.description,
      priceDisplay: existing.data.priceDisplay,
      capacityMin: existing.data.capacityMin,
      capacityMax: existing.data.capacityMax,
      eventTypes: existing.data.eventTypes,
      amenities: existing.data.amenities ?? [],
      policies: existing.data.policies ?? '',
      status: existing.data.status,
      spaces: (existing.data.spaces ?? []).map((s) => ({
        name: s.name,
        kind: s.kind,
        capacitySeating: s.capacitySeating,
        capacityFloating: s.capacityFloating,
        minCapacity: s.minCapacity,
        description: s.description,
        isActive: s.isActive,
      })),
    });
  }, [existing.data, reset]);

  useEffect(() => {
    if (!defaultCountryId || selectedCountryId || countryQuery.trim()) return;
    const defaultCountry = countryOptions.find((item) => item.id === defaultCountryId);
    setValue('locationCountryId', defaultCountryId, {
      shouldDirty: false,
    });
    if (defaultCountry) {
      setCountryQuery(defaultCountry.name);
    }
  }, [countryOptions, countryQuery, defaultCountryId, selectedCountryId, setValue]);

  useEffect(() => {
    if (!selectedCountryOption) return;
    setCountryQuery((current) => (current === selectedCountryOption.name ? current : selectedCountryOption.name));
  }, [selectedCountryOption]);

  useEffect(() => {
    if (!selectedStateOption) return;
    setStateQuery((current) => (current === selectedStateOption.name ? current : selectedStateOption.name));
  }, [selectedStateOption]);

  useEffect(() => {
    if (!selectedCityOption) return;
    setCityQuery((current) => (current === selectedCityOption.name ? current : selectedCityOption.name));
  }, [selectedCityOption]);

  useEffect(() => {
    if (!selectedLocalityOption) return;
    setLocalityQuery((current) => (current === selectedLocalityOption.name ? current : selectedLocalityOption.name));
  }, [selectedLocalityOption]);

  useEffect(() => {
    if (!normalizedPostalCode) return;
    if (stateOptions.length !== 1) return;
    const matchedState = stateOptions[0];
    if (!matchedState || matchedState.id === selectedStateId) return;
    setValue('locationStateId', matchedState.id, { shouldDirty: true });
    setValue('locationCityId', '', { shouldDirty: true });
    setValue('locationLocalityId', '', { shouldDirty: true });
    setStateQuery(matchedState.name);
    setCityQuery('');
    setLocalityQuery('');
  }, [normalizedPostalCode, selectedStateId, setValue, stateOptions]);

  useEffect(() => {
    if (!normalizedPostalCode || !selectedStateId) return;
    if (cityOptions.length !== 1) return;
    const matchedCity = cityOptions[0];
    if (!matchedCity || matchedCity.id === selectedCityId) return;
    setValue('locationCityId', matchedCity.id, { shouldDirty: true });
    setValue('locationLocalityId', '', { shouldDirty: true });
    setCityQuery(matchedCity.name);
    setLocalityQuery('');
  }, [cityOptions, normalizedPostalCode, selectedCityId, selectedStateId, setValue]);

  useEffect(() => {
    if (!selectedStateId) return;
    if (stateOptions.some((item) => item.id === selectedStateId)) return;
    setValue('locationStateId', '', { shouldDirty: true });
    setValue('locationCityId', '', { shouldDirty: true });
    setValue('locationLocalityId', '', { shouldDirty: true });
    setStateQuery('');
    setCityQuery('');
    setLocalityQuery('');
  }, [selectedStateId, setValue, stateOptions]);

  useEffect(() => {
    if (!selectedCityId) return;
    if (cityOptions.some((item) => item.id === selectedCityId)) return;
    setValue('locationCityId', '', { shouldDirty: true });
    setValue('locationLocalityId', '', { shouldDirty: true });
    setCityQuery('');
    setLocalityQuery('');
  }, [cityOptions, selectedCityId, setValue]);

  useEffect(() => {
    if (!selectedLocalityId) return;
    if (localityOptions.some((item) => item.id === selectedLocalityId)) return;
    setValue('locationLocalityId', '', { shouldDirty: true });
    setLocalityQuery('');
  }, [localityOptions, selectedLocalityId, setValue]);

  const matchingLocalities = useMemo(
    () =>
      normalizedPostalCode
        ? localityOptions.filter((item) => item.postalCode === normalizedPostalCode)
        : [],
    [localityOptions, normalizedPostalCode],
  );

  useEffect(() => {
    if (!normalizedPostalCode || !selectedCityId) return;
    if (
      selectedLocalityId &&
      selectedLocalityOption?.postalCode &&
      selectedLocalityOption.postalCode !== normalizedPostalCode
    ) {
      setValue('locationLocalityId', '', { shouldDirty: true });
      setLocalityQuery('');
      return;
    }
    if (matchingLocalities.length === 1) {
      const matchedLocality = matchingLocalities[0];
      if (matchedLocality && matchedLocality.id !== selectedLocalityId) {
        setValue('locationLocalityId', matchedLocality.id, { shouldDirty: true });
        setLocalityQuery(matchedLocality.name);
      }
      return;
    }

    if (
      matchingLocalities.length > 1 &&
      selectedLocalityId &&
      !matchingLocalities.some((item) => item.id === selectedLocalityId)
    ) {
      setValue('locationLocalityId', '', { shouldDirty: true });
      setLocalityQuery('');
    }
  }, [
    matchingLocalities,
    normalizedPostalCode,
    selectedCityId,
    selectedLocalityId,
    selectedLocalityOption?.postalCode,
    setValue,
  ]);

  useEffect(() => {
    if (!selectedLocalityOption?.postalCode) return;
    if (selectedLocalityOption.postalCode === normalizedPostalCode) return;
    setValue('postalCode', selectedLocalityOption.postalCode, { shouldDirty: true });
  }, [normalizedPostalCode, selectedLocalityOption?.postalCode, setValue]);

  const watchedName = watch('name');

  useEffect(() => {
    if (!isNew || slugEditedRef.current) return;
    setValue('slug', slugifyVenueName(watchedName ?? ''), {
      shouldDirty: Boolean((watchedName ?? '').trim()),
    });
  }, [isNew, setValue, watchedName]);

  const handleCountrySelect = useCallback(
    (option: SearchableLocationOption) => {
      setCountryQuery(option.name);
      setValue('locationCountryId', option.id, { shouldDirty: true });
      setValue('locationStateId', '', { shouldDirty: true });
      setValue('locationCityId', '', { shouldDirty: true });
      setValue('locationLocalityId', '', { shouldDirty: true });
      setStateQuery('');
      setCityQuery('');
      setLocalityQuery('');
    },
    [setValue],
  );

  const handleStateSelect = useCallback(
    (option: SearchableLocationOption) => {
      setStateQuery(option.name);
      setValue('locationStateId', option.id, { shouldDirty: true });
      setValue('locationCityId', '', { shouldDirty: true });
      setValue('locationLocalityId', '', { shouldDirty: true });
      setCityQuery('');
      setLocalityQuery('');
    },
    [setValue],
  );

  const handleCitySelect = useCallback(
    (option: SearchableLocationOption) => {
      setCityQuery(option.name);
      setValue('locationCityId', option.id, { shouldDirty: true });
      setValue('locationLocalityId', '', { shouldDirty: true });
      setLocalityQuery('');
    },
    [setValue],
  );

  const handleLocalitySelect = useCallback(
    (option: SearchableLocationOption) => {
      setLocalityQuery(option.name);
      setValue('locationLocalityId', option.id, { shouldDirty: true });
      if (option.postalCode) {
        setValue('postalCode', option.postalCode, { shouldDirty: true });
      }
    },
    [setValue],
  );

  const handleCountryQueryChange = useCallback(
    (nextValue: string) => {
      setCountryQuery(nextValue);
      if (nextValue === selectedCountryOption?.name) return;
      if (selectedCountryId) {
        setValue('locationCountryId', '', { shouldDirty: true });
        setValue('locationStateId', '', { shouldDirty: true });
        setValue('locationCityId', '', { shouldDirty: true });
        setValue('locationLocalityId', '', { shouldDirty: true });
        setStateQuery('');
        setCityQuery('');
        setLocalityQuery('');
      }
    },
    [selectedCountryId, selectedCountryOption?.name, setValue],
  );

  const handleStateQueryChange = useCallback(
    (nextValue: string) => {
      setStateQuery(nextValue);
      if (nextValue === selectedStateOption?.name) return;
      if (selectedStateId) {
        setValue('locationStateId', '', { shouldDirty: true });
        setValue('locationCityId', '', { shouldDirty: true });
        setValue('locationLocalityId', '', { shouldDirty: true });
        setCityQuery('');
        setLocalityQuery('');
      }
    },
    [selectedStateId, selectedStateOption?.name, setValue],
  );

  const handleCityQueryChange = useCallback(
    (nextValue: string) => {
      setCityQuery(nextValue);
      if (nextValue === selectedCityOption?.name) return;
      if (selectedCityId) {
        setValue('locationCityId', '', { shouldDirty: true });
        setValue('locationLocalityId', '', { shouldDirty: true });
        setLocalityQuery('');
      }
    },
    [selectedCityId, selectedCityOption?.name, setValue],
  );

  const handleLocalityQueryChange = useCallback(
    (nextValue: string) => {
      setLocalityQuery(nextValue);
      if (nextValue === selectedLocalityOption?.name) return;
      if (selectedLocalityId) {
        setValue('locationLocalityId', '', { shouldDirty: true });
      }
    },
    [selectedLocalityId, selectedLocalityOption?.name, setValue],
  );

  const mutation = useMutation({
    mutationFn: async (values: VenueForm) => {
      const baseBody: AdminVenueCreate = {
        slug: values.slug,
        name: values.name,
        description: values.description,
        summary: trimOrUndefined(values.summary),
        eventTypes: values.eventTypes,
        capacityMin: values.capacityMin,
        capacityMax: values.capacityMax,
        priceDisplay: values.priceDisplay,
        locationCountryId: values.locationCountryId,
        locationStateId: values.locationStateId,
        locationCityId: values.locationCityId,
        locationLocalityId: values.locationLocalityId,
        postalCode: values.postalCode.trim(),
        venueType: trimOrUndefined(values.venueType),
        rating: values.rating,
        reviewLabel: trimOrUndefined(values.reviewLabel),
        rooms: values.rooms?.toString(),
        parking: trimOrUndefined(values.parking),
        foodPreference: trimOrUndefined(values.foodPreference),
        venueAreas: values.venueAreas,
        facilities: values.facilities,
        tags: values.tags,
        badges: values.badges,
        isPartner: values.isPartner,
        showOnHome: values.showOnHome,
        homeSortOrder: values.homeSortOrder,
        coverImageUrl: undefined,
        galleryImageUrls: [],
        addressLine: values.addressLine,
        amenities: values.amenities,
        spaces: values.spaces.map((space) => ({
          name: space.name,
          kind: space.kind,
          capacitySeating: space.capacitySeating,
          capacityFloating: space.capacityFloating,
          minCapacity: space.minCapacity,
          description: space.description,
          isActive: space.isActive,
        })),
        policies: values.policies?.trim() ? values.policies : undefined,
        status: values.status,
      };

      if (isNew) {
        return api.adminCreateVenue(baseBody);
      }

      const updateBody: AdminVenueUpdate = {
        ...baseBody,
        homeSortOrder: values.homeSortOrder ?? null,
        locationLocalityId: values.locationLocalityId ?? null,
        coverImageUrl: undefined,
        galleryImageUrls: undefined,
      };

      return api.adminUpdateVenue(params.id as string, updateBody);
    },
    onSuccess: (savedVenue) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'venues'] });
      if (params.id) {
        queryClient.invalidateQueries({ queryKey: ['admin', 'venue', params.id] });
      }
      navigate(isNew ? `/venues/${savedVenue.id}` : '/venues');
    },
    onError: (error) => {
      const apiFieldErrors = getProblemFieldErrors(error);
      for (const [fieldName, messages] of Object.entries(apiFieldErrors)) {
        const message = messages?.[0];
        if (!message) continue;
        setError(fieldName as Path<VenueForm>, { type: 'server', message });
      }

      const focusedField = focusFirstVenueError(
        apiFieldErrors as Partial<Record<Path<VenueForm>, string[] | undefined>>,
      );

      toast({
        tone: 'error',
        title: 'Could not save the venue',
        description: toErrorMessage(error, 'Please review the highlighted fields and try again.'),
      });

      if (!focusedField) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
  });

  const invalidateVenueMedia = useCallback(async () => {
    if (!params.id) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'venue-media', params.id] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'venue', params.id] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'venues'] }),
    ]);
  }, [params.id, queryClient]);

  const uploadMedia = useMutation({
    mutationFn: async (files: File[]) => {
      setMediaError(null);
      setUploadProgress({ done: 0, total: files.length });
      const failures: string[] = [];
      let done = 0;
      await runWithConcurrency(files, MEDIA_UPLOAD_CONCURRENCY, async (file) => {
        try {
          const isVideo = file.type.startsWith('video/');
          const presigned = await api.adminPresignMediaUpload({
            kind: isVideo ? 'VIDEO' : 'IMAGE',
            contentType: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
            sizeBytes: file.size,
            fileName: file.name,
          });
          await uploadToPresignedUrl(file, presigned);
          await api.adminFinalizeMediaUpload({ mediaId: presigned.mediaId });
          await api.adminAttachVenueMedia(params.id as string, { mediaId: presigned.mediaId });
        } catch (error) {
          failures.push(`${file.name}: ${toErrorMessage(error, 'upload failed')}`);
        } finally {
          done += 1;
          setUploadProgress({ done, total: files.length });
        }
      });
      return { failures, total: files.length };
    },
    onSuccess: async ({ failures, total }) => {
      setUploadProgress(null);
      // Drop staged previews — successful items are now reflected in the
      // venue media list, failed items can be re-picked from the file
      // dialog.
      clearPending();
      if (failures.length > 0) {
        const uploadedCount = total - failures.length;
        const visibleFailures = failures.slice(0, 3).join('; ');
        const remainingFailures = failures.length - 3;
        setMediaError(
          `${uploadedCount} of ${total} files uploaded. Failed: ${visibleFailures}${
            remainingFailures > 0 ? `; and ${remainingFailures} more` : ''
          }`,
        );
      }
      await invalidateVenueMedia();
    },
    onError: (error) => {
      setUploadProgress(null);
      setMediaError(toErrorMessage(error, 'Could not upload the file.'));
    },
  });

  const reorderMedia = useMutation({
    mutationFn: (mediaIds: string[]) =>
      api.adminReorderVenueMedia(params.id as string, {
        mediaIds,
      }),
    onSuccess: async () => {
      setMediaError(null);
      await invalidateVenueMedia();
    },
    onError: (error) => {
      setMediaError(toErrorMessage(error, 'Could not update the media order.'));
    },
  });

  const clearDragState = useCallback((): void => {
    setDraggedMediaId(null);
    setDropTargetMediaId(null);
  }, []);

  const handleMediaDrop = useCallback(
    (targetMediaId: string): void => {
      if (!draggedMediaId || reorderMedia.isPending) {
        clearDragState();
        return;
      }

      const next = reorderMediaById(mediaItems, draggedMediaId, targetMediaId);
      clearDragState();
      if (next === mediaItems) return;

      reorderMedia.mutate(next.map((media) => media.id));
    },
    [clearDragState, draggedMediaId, mediaItems, reorderMedia],
  );

  const handleMediaDragStart = useCallback(
    (event: DragEvent<HTMLDivElement>, mediaId: string): void => {
      if (reorderMedia.isPending) {
        event.preventDefault();
        return;
      }

      const target = event.target;
      if (target instanceof HTMLElement && target.closest('[data-no-drag="true"]')) {
        event.preventDefault();
        return;
      }

      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', mediaId);
      setDraggedMediaId(mediaId);
      setDropTargetMediaId(mediaId);
      setMediaError(null);
    },
    [reorderMedia.isPending],
  );

  const setCoverMedia = useMutation({
    mutationFn: (mediaId: string) =>
      api.adminSetVenueCoverMedia(params.id as string, {
        mediaId,
      }),
    onSuccess: async () => {
      setMediaError(null);
      await invalidateVenueMedia();
    },
    onError: (error) => {
      setMediaError(toErrorMessage(error, 'Could not update the cover image.'));
    },
  });

  const removeMedia = useMutation({
    mutationFn: (mediaId: string) => api.adminDeleteVenueMedia(params.id as string, mediaId),
    onSuccess: async () => {
      setMediaError(null);
      await invalidateVenueMedia();
    },
    onError: (error) => {
      setMediaError(toErrorMessage(error, 'Could not remove the media item.'));
    },
  });

  const removeAllImages = useMutation({
    mutationFn: () => api.adminDeleteVenueImages(params.id as string),
    onSuccess: async () => {
      setIsRemoveAllImagesOpen(false);
      setMediaError(null);
      await invalidateVenueMedia();
      toast({
        tone: 'success',
        title: 'All venue images removed',
        description: 'Venue images were removed in one action. Video media, if any, was left untouched.',
      });
    },
    onError: async (error) => {
      const description = toErrorMessage(error, 'Could not remove the venue images.');
      setMediaError(description);
      await invalidateVenueMedia();
      toast({
        tone: 'error',
        title: 'Could not remove every image',
        description,
      });
    },
  });

  const setVideoThumbnail = useMutation({
    mutationFn: ({
      mediaId,
      thumbnailMediaId,
    }: {
      mediaId: string;
      thumbnailMediaId: string | null;
    }) =>
      api.adminSetVenueVideoThumbnail(params.id as string, mediaId, {
        thumbnailMediaId,
      }),
    onSuccess: async () => {
      setMediaError(null);
      await invalidateVenueMedia();
    },
    onError: (error) => {
      setMediaError(toErrorMessage(error, 'Could not update the immersive tour thumbnail.'));
    },
  });

  const stageVideoFiles = useCallback(
    (files: File[]) => {
      const onlyVideos = files.filter((file) => file.type.startsWith('video/'));
      if (onlyVideos.length === 0) {
        setMediaError('This uploader only accepts MP4 or WebM immersive-tour videos.');
        return;
      }
      if (onlyVideos.length !== files.length) {
        setMediaError('Only video files were added here. Use the media library above for venue images.');
      }
      stageFiles(onlyVideos);
    },
    [stageFiles],
  );

  usePrompt({
    when: isDirty && !mutation.isPending,
    message: 'You have unsaved venue changes. Leave this page?',
  });

  useBeforeUnload(
    useCallback(
      (event) => {
        if (!isDirty || mutation.isPending) return;
        event.preventDefault();
        event.returnValue = '';
      },
      [isDirty, mutation.isPending],
    ),
  );

  const slugField = register('slug');
  const postalCodeField = register('postalCode');
  const snapshot = watch();
  const locationSummary = {
    country:
      locationOptions.data?.countries.find((item) => item.id === snapshot.locationCountryId)?.name ??
      existing.data?.countryName ??
      '—',
    state:
      locationOptions.data?.states.find((item) => item.id === snapshot.locationStateId)?.name ??
      existing.data?.stateName ??
      '—',
    city:
      locationOptions.data?.cities.find((item) => item.id === snapshot.locationCityId)?.name ??
      existing.data?.city ??
      '—',
    locality:
      locationOptions.data?.localities.find((item) => item.id === snapshot.locationLocalityId)?.name ??
      existing.data?.locality ??
      '—',
    postalCode: snapshot.postalCode || existing.data?.postalCode || '—',
  };

  if (!isNew && existing.isLoading) {
    return <LogoLoader label="Loading venue…" className="py-16" />;
  }

  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Venue operations"
        title={isNew ? 'Create venue' : existing.data?.name ?? 'Edit venue'}
        description="Keep venue details complete so listings, sales review, and homepage curation stay reliable."
        backTo="/venues"
        backLabel="Back to venues"
        meta={
          <AdminStatusBadge
            label={snapshot.status ? snapshot.status.toLowerCase() : 'draft'}
            tone={
              snapshot.status === 'PUBLISHED'
                ? 'success'
                : snapshot.status === 'ARCHIVED'
                  ? 'warning'
                  : 'default'
            }
          />
        }
      />

      <form
        onSubmit={handleSubmit(
          (values) => mutation.mutate(values),
          (invalidFields) => {
            focusFirstVenueError(invalidFields);
            toast({
              tone: 'error',
              title: 'Review the highlighted fields',
              description: 'The first invalid field has been brought into view.',
            });
          },
        )}
      >
        <input type="hidden" {...register('locationCountryId')} />
        <input type="hidden" {...register('locationStateId')} />
        <input type="hidden" {...register('locationCityId')} />
        <input type="hidden" {...register('locationLocalityId')} />
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex flex-col gap-6">
            <AdminFormSection
              eyebrow="Basics"
              title="Listing identity"
              description="This section controls how the venue is represented across internal admin lists and public discovery surfaces."
            >
              <AdminField label="Name" required error={errors.name?.message}>
                <input className="admin-input" {...register('name')} />
              </AdminField>
              <AdminField label="Slug" required error={errors.slug?.message}>
                <input
                  className="admin-input"
                  {...slugField}
                  onChange={(event) => {
                    slugEditedRef.current = event.target.value.trim().length > 0;
                    slugField.onChange(event);
                  }}
                />
              </AdminField>
              <AdminField label="Country" required error={errors.locationCountryId?.message}>
                <SearchableLocationField
                  inputRef={countryInputRef}
                  inputName="locationCountryId__display"
                  invalid={Boolean(errors.locationCountryId)}
                  value={countryQuery}
                  onValueChange={handleCountryQueryChange}
                  options={countryOptions}
                  onSelect={handleCountrySelect}
                  placeholder="Search country"
                  emptyMessage="No country found"
                />
              </AdminField>
              <AdminField label="Pincode" required error={errors.postalCode?.message}>
                <input
                  className="admin-input"
                  inputMode="numeric"
                  placeholder="560078"
                  {...postalCodeField}
                  ref={(element) => {
                    postalCodeField.ref(element);
                    postalCodeInputRef.current = element;
                  }}
                />
              </AdminField>
              <AdminField label="State" required error={errors.locationStateId?.message}>
                <SearchableLocationField
                  inputRef={stateInputRef}
                  inputName="locationStateId__display"
                  invalid={Boolean(errors.locationStateId)}
                  value={stateQuery}
                  onValueChange={handleStateQueryChange}
                  options={stateOptions}
                  onSelect={handleStateSelect}
                  placeholder={selectedCountryId ? 'Search state' : 'Select country first'}
                  emptyMessage="No state found"
                  disabled={!selectedCountryId}
                />
              </AdminField>
              <AdminField label="City" required error={errors.locationCityId?.message}>
                <SearchableLocationField
                  inputRef={cityInputRef}
                  inputName="locationCityId__display"
                  invalid={Boolean(errors.locationCityId)}
                  value={cityQuery}
                  onValueChange={handleCityQueryChange}
                  options={cityOptions}
                  onSelect={handleCitySelect}
                  placeholder={selectedStateId ? 'Search city' : 'Select state first'}
                  emptyMessage="No city found"
                  disabled={!selectedStateId}
                />
              </AdminField>
              <AdminField label="Locality" error={errors.locationLocalityId?.message}>
                <SearchableLocationField
                  inputRef={localityInputRef}
                  inputName="locationLocalityId__display"
                  invalid={Boolean(errors.locationLocalityId)}
                  value={localityQuery}
                  onValueChange={handleLocalityQueryChange}
                  options={localityOptions}
                  onSelect={handleLocalitySelect}
                  placeholder={selectedCityId ? 'Search locality' : 'Select city first'}
                  emptyMessage="No locality found"
                  disabled={!selectedCityId}
                  getOptionLabel={formatLocationOptionLabel}
                />
              </AdminField>
              {selectedCityId && locationOptions.isSuccess && !locationOptions.isFetching && localityOptions.length === 0 ? (
                <div className="md:col-span-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
                  No localities found for the selected city.{' '}
                  <a
                    href="/locations"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline hover:text-amber-700"
                  >
                    Add localities on the Locations page
                  </a>
                  {' — this page will stay open.'}
                </div>
              ) : null}
              <AdminField label="Status" required error={errors.status?.message}>
                <select className="admin-select" {...register('status')}>
                  <option value="DRAFT">Draft</option>
                  <option value="PUBLISHED">Published</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </AdminField>
              <AdminField label="Venue type" error={errors.venueType?.message}>
                <select className="admin-select" {...register('venueType')}>
                  <option value="">Select venue type</option>
                  {venueTypeOptions.map((option) => (
                    <option key={option.id} value={option.label}>
                      {option.label}
                    </option>
                  ))}
                  {renderLegacyOption(watch('venueType'), venueTypeOptions)}
                </select>
              </AdminField>
              <AdminField label="Rating" error={errors.rating?.message}>
                <Controller
                  control={control}
                  name="rating"
                  render={({ field }) => (
                    <StarRatingInput value={field.value} onChange={field.onChange} />
                  )}
                />
              </AdminField>
              <AdminField label="Review label" error={errors.reviewLabel?.message}>
                <select className="admin-select" {...register('reviewLabel')}>
                  <option value="">Select review label</option>
                  {reviewLabelOptions.map((option) => (
                    <option key={option.id} value={option.label}>
                      {option.label}
                    </option>
                  ))}
                  {renderLegacyOption(watch('reviewLabel'), reviewLabelOptions)}
                </select>
              </AdminField>
              <AdminField label="Full address" required error={errors.addressLine?.message} className="md:col-span-2">
                <input className="admin-input" {...register('addressLine')} />
              </AdminField>
              <AdminField label="Card summary" error={errors.summary?.message} className="md:col-span-2">
                <textarea rows={3} className="admin-textarea" {...register('summary')} />
              </AdminField>
              <AdminField label="Description" required error={errors.description?.message} className="md:col-span-2">
                <textarea rows={6} className="admin-textarea" {...register('description')} />
              </AdminField>
            </AdminFormSection>

            <AdminFormSection
              eyebrow="Commercial guidance"
              title="Capacity and internal pricing"
              description="Public pages remain quote-led, but operators still need capacity and pricing guidance inside admin."
            >
              <AdminField label="Capacity min" required error={errors.capacityMin?.message}>
                <input type="number" min={1} className="admin-input" {...register('capacityMin')} />
              </AdminField>
              <AdminField label="Capacity max" required error={errors.capacityMax?.message}>
                <input type="number" min={1} className="admin-input" {...register('capacityMax')} />
              </AdminField>
              <AdminField label="Internal price guidance" required error={errors.priceDisplay?.message}>
                <input
                  className="admin-input"
                  placeholder="Internal quote guidance only"
                  {...register('priceDisplay')}
                />
              </AdminField>
              <AdminField
                label="Rooms"
                error={errors.rooms?.message}>
                <input
                  type="number"
                  min={1}
                  step={1}
                  className="admin-input"
                  placeholder="e.g. 45"
                  {...register('rooms')}
                />
              </AdminField>
              <AdminField label="Parking" error={errors.parking?.message}>
                <select className="admin-select" {...register('parking')}>
                  <option value="">Select parking option</option>
                  {parkingOptions.map((option) => (
                    <option key={option.id} value={option.label}>
                      {option.label}
                    </option>
                  ))}
                  {renderLegacyOption(watch('parking'), parkingOptions)}
                </select>
              </AdminField>
              <AdminField label="Food preference" error={errors.foodPreference?.message}>
                <select className="admin-select" {...register('foodPreference')}>
                  <option value="">Select food preference</option>
                  {foodPreferenceOptions.map((option) => (
                    <option key={option.id} value={option.label}>
                      {option.label}
                    </option>
                  ))}
                  {renderLegacyOption(watch('foodPreference'), foodPreferenceOptions)}
                </select>
              </AdminField>
              <AdminField label="Homepage sort order" error={errors.homeSortOrder?.message}>
                <input type="number" min={0} max={1000} className="admin-input" {...register('homeSortOrder')} />
              </AdminField>
            </AdminFormSection>

            <AdminFormSection
              eyebrow="Attributes"
              title="Tags, badges, and supported event types"
              description="Group discovery tags and supported occasions so the team can update them quickly."
            >
              <AdminField
                label="Listing tags"
                error={errors.tags?.message as string | undefined}
                hint="Used as quick-filter chips on the public listing page."
                className="md:col-span-2"
              >
                <div className="flex flex-wrap gap-2">
                  {tagOptions.length === 0 ? (
                    <p className="text-sm text-slate-500">No tag options configured yet.</p>
                  ) : null}
                  {tagOptions.map((option) => {
                    const active = selectedTags.some((t) => t.toLowerCase() === option.label.toLowerCase());
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => toggleArrayValue('tags', option.label)}
                        className={`rounded-full border px-3 py-1.5 text-sm transition ${
                          active
                            ? 'border-amber-500 bg-amber-50 text-amber-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                        aria-pressed={active}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                  {selectedTags
                    .filter((value) => !tagOptions.some((opt) => opt.label.toLowerCase() === value.toLowerCase()))
                    .map((value) => (
                      <button
                        key={`legacy-tag-${value}`}
                        type="button"
                        onClick={() => toggleArrayValue('tags', value)}
                        className="rounded-full border border-slate-300 bg-slate-100 px-3 py-1.5 text-sm text-slate-600 line-through"
                        title="Legacy value — click to remove"
                      >
                        {value}
                      </button>
                    ))}
                </div>
              </AdminField>
              <AdminField
                label="Badges"
                error={errors.badges?.message as string | undefined}
                hint="Visual badges shown on venue cards."
                className="md:col-span-2"
              >
                <div className="flex flex-wrap gap-2">
                  {badgeOptions.length === 0 ? (
                    <p className="text-sm text-slate-500">No badge options configured yet.</p>
                  ) : null}
                  {badgeOptions.map((option) => {
                    const active = selectedBadges.some((b) => b.toLowerCase() === option.label.toLowerCase());
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => toggleArrayValue('badges', option.label)}
                        className={`rounded-full border px-3 py-1.5 text-sm transition ${
                          active
                            ? 'border-amber-500 bg-amber-50 text-amber-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                        aria-pressed={active}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                  {selectedBadges
                    .filter((value) => !badgeOptions.some((opt) => opt.label.toLowerCase() === value.toLowerCase()))
                    .map((value) => (
                      <button
                        key={`legacy-badge-${value}`}
                        type="button"
                        onClick={() => toggleArrayValue('badges', value)}
                        className="rounded-full border border-slate-300 bg-slate-100 px-3 py-1.5 text-sm text-slate-600 line-through"
                        title="Legacy value — click to remove"
                      >
                        {value}
                      </button>
                    ))}
                </div>
              </AdminField>
              <AdminField
                label="Venue areas"
                error={errors.venueAreas?.message as string | undefined}
                hint="Indoor and outdoor zones the venue can host events in."
                className="md:col-span-2"
              >
                <div className="space-y-4">
                  {venueAreaLeafOptions.length === 0 ? (
                    <p className="text-sm text-slate-500">No venue-area options configured yet.</p>
                  ) : null}
                  {Array.from(venueAreasByParent.entries()).map(([parent, options]) => (
                    <div key={parent}>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {parent}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {options.map((option) => {
                          const active = selectedVenueAreas.includes(option.label);
                          return (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => toggleArrayValue('venueAreas', option.label)}
                              className={`rounded-full border px-3 py-1.5 text-sm transition ${
                                active
                                  ? 'border-amber-500 bg-amber-50 text-amber-900'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                              }`}
                              aria-pressed={active}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  {selectedVenueAreas
                    .filter((v) => !venueAreaLeafOptions.some((o) => o.label === v))
                    .map((v) => (
                      <button
                        key={`legacy-area-${v}`}
                        type="button"
                        onClick={() => toggleArrayValue('venueAreas', v)}
                        className="rounded-full border border-slate-300 bg-slate-100 px-3 py-1.5 text-sm text-slate-600 line-through"
                        title="Legacy value — click to remove"
                      >
                        {v}
                      </button>
                    ))}
                </div>
              </AdminField>
              <AdminField
                label="Facilities"
                error={errors.facilities?.message as string | undefined}
                hint="Catering, alcohol, decoration, and DJ policy options the venue supports."
                className="md:col-span-2"
              >
                <div className="space-y-4">
                  {facilityLeafOptions.length === 0 ? (
                    <p className="text-sm text-slate-500">No facility options configured yet.</p>
                  ) : null}
                  {Array.from(facilitiesByParent.entries()).map(([parent, options]) => (
                    <div key={parent}>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {parent}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {options.map((option) => {
                          const active = selectedFacilities.includes(option.label);
                          return (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => toggleArrayValue('facilities', option.label)}
                              className={`rounded-full border px-3 py-1.5 text-sm transition ${
                                active
                                  ? 'border-amber-500 bg-amber-50 text-amber-900'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                              }`}
                              aria-pressed={active}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  {selectedFacilities
                    .filter((v) => !facilityLeafOptions.some((o) => o.label === v))
                    .map((v) => (
                      <button
                        key={`legacy-facility-${v}`}
                        type="button"
                        onClick={() => toggleArrayValue('facilities', v)}
                        className="rounded-full border border-slate-300 bg-slate-100 px-3 py-1.5 text-sm text-slate-600 line-through"
                        title="Legacy value — click to remove"
                      >
                        {v}
                      </button>
                    ))}
                </div>
              </AdminField>
              <AdminField
                label="Amenities"
                error={errors.amenities?.message as string | undefined}
                hint="Click to toggle. Add custom amenities below if your list is incomplete."
                className="md:col-span-2"
              >
                <div className="flex flex-wrap gap-2">
                  {amenityOptions.map((option) => {
                    const active = selectedAmenities.some(
                      (v) => v.toLowerCase() === option.label.toLowerCase(),
                    );
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => toggleArrayValue('amenities', option.label)}
                        className={`rounded-full border px-3 py-1.5 text-sm transition ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-[0_1px_2px_rgba(0,113,227,0.28)]'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                        }`}
                        aria-pressed={active}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                  {selectedAmenities
                    .filter(
                      (v) =>
                        !amenityOptions.some((o) => o.label.toLowerCase() === v.toLowerCase()),
                    )
                    .map((v) => (
                      <button
                        key={`custom-amenity-${v}`}
                        type="button"
                        onClick={() => toggleArrayValue('amenities', v)}
                        className="rounded-full border border-[var(--accent)] bg-[var(--accent)] px-3 py-1.5 text-sm text-white"
                        title="Custom amenity — click to remove"
                      >
                        {v} ✕
                      </button>
                    ))}
                </div>
                <CustomAmenityAdder
                  onAdd={(value) => {
                    const trimmed = value.trim();
                    if (!trimmed) return;
                    const lc = trimmed.toLowerCase();
                    const current = (getValues('amenities') ?? []) as string[];
                    if (current.some((item) => item.toLowerCase() === lc)) return;
                    setValue('amenities', [...current, trimmed], { shouldDirty: true });
                  }}
                />
              </AdminField>
              <div className="md:col-span-2">
                <p className="admin-section-title">Supported event types <span aria-hidden="true" className="text-rose-500">*</span></p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {eventTypes.map((eventType) => (
                    <label
                      key={eventType}
                      className="flex items-center gap-3 rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700"
                    >
                      <input
                        type="checkbox"
                        value={eventType}
                        className="admin-checkbox"
                        {...register('eventTypes')}
                      />
                      {eventType.charAt(0) + eventType.slice(1).toLowerCase()}
                    </label>
                  ))}
                </div>
                {errors.eventTypes?.message ? (
                  <p className="mt-2 text-sm font-medium text-rose-600">
                    {errors.eventTypes.message as string}
                  </p>
                ) : null}
              </div>
              <div className="md:col-span-2 space-y-3">
                <label className="flex items-center gap-3 rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  <input type="checkbox" className="admin-checkbox" {...register('isPartner')} />
                  Mark as VOMP partner
                </label>
                <label className="flex items-center gap-3 rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  <input type="checkbox" className="admin-checkbox" {...register('showOnHome')} />
                  Feature in homepage venue section
                </label>
              </div>
            </AdminFormSection>

            <AdminFormSection
              eyebrow="Spaces"
              title="Event spaces and capacities"
              description="List each bookable space with seating and floating capacities. Used by enquiry forms to match guest counts."
            >
              <div className="md:col-span-2 space-y-3">
                {spaceFields.fields.length === 0 ? (
                  <p className="rounded-[10px] border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm text-slate-600">
                    No spaces added yet. Add an indoor hall, lawn, terrace, or any bookable area.
                  </p>
                ) : null}

                {spaceFields.fields.map((field, index) => (
                  <div
                    key={field.id}
                    className="grid gap-3 rounded-[10px] border border-slate-200 bg-white p-4 md:grid-cols-12"
                  >
                    <AdminField
                      label="Name"
                      required
                      error={errors.spaces?.[index]?.name?.message as string | undefined}
                      className="md:col-span-4"
                    >
                      <input
                        className="admin-input"
                        placeholder="e.g. Grand Ballroom"
                        {...register(`spaces.${index}.name` as const)}
                      />
                    </AdminField>
                    <AdminField
                      label="Kind"
                      required
                      error={errors.spaces?.[index]?.kind?.message as string | undefined}
                      className="md:col-span-2"
                    >
                      <select className="admin-input" {...register(`spaces.${index}.kind` as const)}>
                        <option value="INDOOR">Indoor</option>
                        <option value="OUTDOOR">Outdoor</option>
                        <option value="POOLSIDE">Poolside</option>
                        <option value="TERRACE">Terrace</option>
                        <option value="LAWN">Lawn</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </AdminField>
                    <AdminField
                      label="Seating"
                      error={errors.spaces?.[index]?.capacitySeating?.message as string | undefined}
                      className="md:col-span-2"
                    >
                      <input
                        type="number"
                        min={1}
                        className="admin-input"
                        {...register(`spaces.${index}.capacitySeating` as const)}
                      />
                    </AdminField>
                    <AdminField
                      label="Floating"
                      error={errors.spaces?.[index]?.capacityFloating?.message as string | undefined}
                      className="md:col-span-2"
                    >
                      <input
                        type="number"
                        min={1}
                        className="admin-input"
                        {...register(`spaces.${index}.capacityFloating` as const)}
                      />
                    </AdminField>
                    <AdminField
                      label="Min"
                      error={errors.spaces?.[index]?.minCapacity?.message as string | undefined}
                      className="md:col-span-2"
                    >
                      <input
                        type="number"
                        min={1}
                        className="admin-input"
                        {...register(`spaces.${index}.minCapacity` as const)}
                      />
                    </AdminField>
                    <AdminField
                      label="Description"
                      error={errors.spaces?.[index]?.description?.message as string | undefined}
                      className="md:col-span-8"
                    >
                      <input
                        className="admin-input"
                        placeholder="Optional notes about this space"
                        {...register(`spaces.${index}.description` as const)}
                      />
                    </AdminField>
                    <AdminField label="Status" className="md:col-span-3">
                      <label className="flex h-[42px] items-center gap-2 rounded-[12px] border border-slate-200 bg-white px-3 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                          {...register(`spaces.${index}.isActive` as const)}
                        />
                        <span>Active &mdash; show on site</span>
                      </label>
                    </AdminField>
                    <div className="flex items-end md:col-span-1">
                      <button
                        type="button"
                        className="admin-btn-secondary w-full text-rose-600"
                        onClick={() => spaceFields.remove(index)}
                        aria-label={`Remove space ${index + 1}`}
                      >
                        <AdminIcon name="close" className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() =>
                    spaceFields.append({
                      name: '',
                      kind: 'INDOOR',
                      capacitySeating: null,
                      capacityFloating: null,
                      minCapacity: null,
                      description: null,
                      isActive: true,
                    })
                  }
                >
                  <AdminIcon name="plus" className="h-4 w-4" />
                  Add space
                </button>
              </div>
            </AdminFormSection>

            <AdminFormSection
              eyebrow="Media"
              title="Venue media library"
              description="Manage the image and video set used for venue cards, galleries, and immersive-tour support."
            >
              {isNew ? (
                <div className="md:col-span-2 rounded-[12px] border border-dashed border-slate-300 bg-slate-50 px-5 py-6 text-sm leading-6 text-slate-600">
                  Save the venue once, then upload and arrange the media library from this section.
                </div>
              ) : (
                <div className="md:col-span-2 space-y-4">
                  <div className="flex flex-wrap items-center gap-3 rounded-[12px] border border-slate-200 bg-slate-50/90 px-4 py-4">
                    <label className="admin-btn-secondary cursor-pointer">
                      <AdminIcon name="plus" className="h-4 w-4" />
                      Choose images or video
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                        multiple
                        className="sr-only"
                        disabled={uploadMedia.isPending || !venueMedia.data?.uploadsEnabled}
                        onChange={(event) => {
                          const files = Array.from(event.target.files ?? []);
                          event.target.value = '';
                          stageFiles(files);
                        }}
                      />
                    </label>
                    <p className="text-sm text-slate-500">
                      {venueMedia.data?.uploadsEnabled
                        ? 'JPG, PNG, or WEBP images (≤15 MB) and MP4 or WebM videos (≤100 MB). Up to 50 items per venue. Preview before you upload.'
                        : 'Media uploads are not configured on the API yet.'}
                    </p>
                  </div>

                  {pendingPreviews.length > 0 ? (
                    <div className="rounded-[12px] border border-slate-200 bg-white px-4 py-4 shadow-[var(--shadow-xs)]">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm font-semibold text-slate-900">
                          Ready to upload · {pendingPreviews.length}{' '}
                          {pendingPreviews.length === 1 ? 'item' : 'items'}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="admin-btn-secondary"
                            disabled={uploadMedia.isPending}
                            onClick={clearPending}
                          >
                            Clear
                          </button>
                          <button
                            type="button"
                            className="admin-btn-primary"
                            disabled={uploadMedia.isPending || !venueMedia.data?.uploadsEnabled}
                            onClick={() => {
                              if (pendingFiles.length === 0) return;
                              uploadMedia.mutate(pendingFiles);
                            }}
                          >
                            <AdminIcon name="plus" className="h-4 w-4" />
                            {uploadMedia.isPending
                              ? uploadProgress
                                ? `Uploading ${uploadProgress.done}/${uploadProgress.total}…`
                                : 'Uploading…'
                              : `Upload ${pendingFiles.length} ${
                                  pendingFiles.length === 1 ? 'file' : 'files'
                                }`}
                          </button>
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {pendingPreviews.map((preview) => (
                          <div
                            key={preview.id}
                            className="group relative overflow-hidden rounded-2xl border border-dashed border-slate-300 bg-slate-50"
                          >
                            <div className="relative aspect-[4/3] w-full bg-slate-100">
                              {preview.kind === 'VIDEO' ? (
                                <video
                                  src={preview.url}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  className="absolute inset-0 h-full w-full object-cover"
                                />
                              ) : (
                                <img
                                  src={preview.url}
                                  alt={preview.name}
                                  className="absolute inset-0 h-full w-full object-cover"
                                />
                              )}
                              <span className="absolute left-2 top-2 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                                {preview.kind === 'VIDEO' ? 'Video' : 'Image'}
                              </span>
                              <button
                                type="button"
                                title="Remove from queue"
                                onClick={() => removePending(preview.id)}
                                disabled={uploadMedia.isPending}
                                className="absolute right-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-slate-900 shadow disabled:opacity-40"
                              >
                                Remove
                              </button>
                            </div>
                            <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] text-slate-500">
                              <span className="truncate">{preview.name}</span>
                              <span className="shrink-0">
                                {(preview.size / (1024 * 1024)).toFixed(1)} MB
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {mediaError ? (
                    <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                      {mediaError}
                    </div>
                  ) : null}

                  {venueMedia.isLoading ? (
                    <LogoLoader label="Loading venue media…" className="py-8" />
                  ) : venueMedia.data?.items.length ? (
                    <div className="space-y-3">
                      <div className="flex flex-col gap-3 rounded-[10px] border border-slate-200 bg-slate-50/90 px-4 py-3 text-sm text-slate-600 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1">
                          {draggedMedia ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-slate-950 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white">
                                Dragging
                              </span>
                              <span className="font-semibold text-slate-900">
                                {draggedMedia.fileName ?? 'Selected media item'}
                              </span>
                              <span>
                                {dropTargetIndex >= 0
                                  ? `Drop on slot #${dropTargetIndex + 1} to place it there.`
                                  : 'Move over another card to choose its new position.'}
                              </span>
                            </div>
                          ) : (
                            <p>
                              Click and hold any media card to drag it into a new position. The first ready image stays the default gallery lead unless you set another cover image.
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="text-xs font-medium text-slate-500">
                            {removableImageIds.length} image{removableImageIds.length === 1 ? '' : 's'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsRemoveAllImagesOpen(true)}
                            disabled={
                              removableImageIds.length === 0 ||
                              removeAllImages.isPending ||
                              removeMedia.isPending
                            }
                            className="admin-btn-danger disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Remove all images
                          </button>
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                      {venueMedia.data.items.map((item, index) => {
                        const isVideo = item.kind === 'VIDEO';
                        const isCover = venueMedia.data.coverMediaId === item.id;
                        const isDragged = draggedMediaId === item.id;
                        const isDropTarget = dropTargetMediaId === item.id && draggedMediaId !== item.id;
                        return (
                          <div
                            key={item.id}
                            draggable={!reorderMedia.isPending}
                            onDragStart={(event) => handleMediaDragStart(event, item.id)}
                            onDragOver={(event) => {
                              if (!draggedMediaId || reorderMedia.isPending) return;
                              event.preventDefault();
                              event.dataTransfer.dropEffect = 'move';
                              if (dropTargetMediaId !== item.id) setDropTargetMediaId(item.id);
                            }}
                            onDrop={(event) => {
                              event.preventDefault();
                              handleMediaDrop(item.id);
                            }}
                            onDragEnd={clearDragState}
                            onDragLeave={(event) => {
                              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                              if (dropTargetMediaId === item.id) setDropTargetMediaId(null);
                            }}
                            className={`group relative overflow-hidden rounded-2xl border bg-white shadow-[var(--shadow-xs)] transition ${
                              isDropTarget
                                ? 'border-sky-400 ring-2 ring-sky-200 shadow-[var(--shadow-sm)]'
                                : 'border-slate-200'
                            } ${
                              isDragged
                                ? 'scale-[0.985] rotate-[0.6deg] opacity-50 shadow-[var(--shadow-md)]'
                                : 'hover:-translate-y-0.5'
                            } ${reorderMedia.isPending ? 'cursor-progress' : 'cursor-grab active:cursor-grabbing'}`}
                          >
                            <div className="relative aspect-[4/3] bg-slate-100">
                              {isVideo && item.url ? (
                                <video
                                  src={item.url}
                                  data-no-drag="true"
                                  className="h-full w-full object-cover"
                                  muted
                                  playsInline
                                  preload="metadata"
                                  controls
                                />
                              ) : item.variants?.thumbnail ?? item.variants?.card ? (
                                <img
                                  src={item.variants?.card ?? item.variants?.thumbnail ?? ''}
                                  alt={item.fileName ?? `Venue media ${index + 1}`}
                                  className="h-full w-full object-cover"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center px-3 text-center text-xs font-semibold text-slate-500">
                                  {item.state === 'FAILED' ? 'Processing failed' : 'Processing…'}
                                </div>
                              )}

                              <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
                                {isCover ? (
                                  <span className="rounded-full bg-slate-950 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white">
                                    Cover
                                  </span>
                                ) : null}
                                {isVideo ? (
                                  <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-700">
                                    Video
                                  </span>
                                ) : null}
                                {item.state !== 'READY' ? (
                                  <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white">
                                    {item.state.toLowerCase()}
                                  </span>
                                ) : null}
                              </div>

                              {isDragged ? (
                                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/20">
                                  <div className="rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-900 shadow">
                                    Moving #{index + 1}
                                  </div>
                                </div>
                              ) : null}

                              {isDropTarget ? (
                                <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-[10px] border-2 border-dashed border-sky-500 bg-sky-500/10">
                                  <div className="rounded-full bg-sky-600 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-white shadow">
                                    Drop to place at #{index + 1}
                                  </div>
                                </div>
                              ) : null}

                              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent p-2 opacity-0 transition group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100">
                                <div className="flex items-center gap-2">
                                  <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-900 shadow">
                                    Hold to drag
                                  </span>
                                  <span className="rounded-full bg-slate-950/65 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white">
                                    #{index + 1}
                                  </span>
                                </div>
                                <div className="flex gap-1">
                                  {!isVideo ? (
                                    <button
                                      type="button"
                                      data-no-drag="true"
                                      title={isCover ? 'Already cover' : 'Make cover'}
                                      onClick={() => setCoverMedia.mutate(item.id)}
                                      disabled={setCoverMedia.isPending || isCover}
                                      className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-900 shadow disabled:opacity-40"
                                    >
                                      Cover
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    data-no-drag="true"
                                    title="Remove"
                                    onClick={() => removeMedia.mutate(item.id)}
                                    disabled={removeMedia.isPending}
                                    className="rounded-full bg-rose-600/95 px-2 py-0.5 text-[11px] font-semibold text-white shadow disabled:opacity-40"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                              <p className="truncate font-medium text-slate-700" title={item.fileName ?? undefined}>
                                {item.fileName ?? `Item ${index + 1}`}
                              </p>
                              <span className="shrink-0 text-[11px] text-slate-400">
                                {item.width && item.height ? `${item.width}×${item.height}` : isVideo ? 'video' : 'image'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-[12px] border border-dashed border-slate-300 bg-slate-50 px-5 py-6 text-sm leading-6 text-slate-600">
                      Upload the first venue image to create the managed media library.
                    </div>
                  )}
                </div>
              )}
            </AdminFormSection>

            <AdminFormSection
              eyebrow="Immersive tour"
              title="Venue video experience"
              description="If at least one ready video exists, the public venue page shows the immersive-tour section. Choose a polished thumbnail from your uploaded venue images."
            >
              {isNew ? (
                <div className="md:col-span-2 rounded-[12px] border border-dashed border-slate-300 bg-slate-50 px-5 py-6 text-sm leading-6 text-slate-600">
                  Save the venue once, then upload the immersive-tour video and assign its thumbnail from this section.
                </div>
              ) : (
                <div className="md:col-span-2 space-y-4">
                  <div className="flex flex-wrap items-center gap-3 rounded-[12px] border border-slate-200 bg-slate-50/90 px-4 py-4">
                    <label className="admin-btn-secondary cursor-pointer">
                      <AdminIcon name="plus" className="h-4 w-4" />
                      Upload immersive tour video
                      <input
                        type="file"
                        accept="video/mp4,video/webm"
                        multiple
                        className="sr-only"
                        disabled={uploadMedia.isPending || !venueMedia.data?.uploadsEnabled}
                        onChange={(event) => {
                          const files = Array.from(event.target.files ?? []);
                          event.target.value = '';
                          stageVideoFiles(files);
                        }}
                      />
                    </label>
                    <p className="text-sm text-slate-500">
                      The first ready video appears on the public venue page. Reorder the media library above if you want a different clip to lead the immersive tour.
                    </p>
                  </div>

                  {videoMediaItems.length ? (
                    <div className="grid gap-4 lg:grid-cols-2">
                      {videoMediaItems.map((item, index) => {
                        const selectedThumbnailMediaId =
                          imageMediaItems.find(
                            (candidate) =>
                              posterUrlForMedia(candidate) !== null &&
                              posterUrlForMedia(candidate) === item.thumbnailUrl,
                          )?.id ?? '';
                        return (
                          <div
                            key={item.id}
                            className="overflow-hidden rounded-[12px] border border-slate-200 bg-white shadow-[var(--shadow-xs)]"
                          >
                            <div className="relative aspect-[16/10] bg-slate-100">
                              {item.thumbnailUrl ? (
                                <img
                                  src={item.thumbnailUrl}
                                  alt={item.fileName ?? `Venue video ${index + 1}`}
                                  className="h-full w-full object-cover"
                                  loading="lazy"
                                />
                              ) : item.url ? (
                                <video
                                  src={item.url}
                                  className="h-full w-full object-cover"
                                  muted
                                  playsInline
                                  preload="metadata"
                                  controls
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center px-4 text-center text-sm font-medium text-slate-500">
                                  Video is still processing.
                                </div>
                              )}

                              <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                                <span className="rounded-full bg-slate-950 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white">
                                  {index === 0 ? 'Live on public page' : 'Immersive video'}
                                </span>
                                {item.thumbnailUrl ? (
                                  <span className="rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-700">
                                    Custom thumbnail
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            <div className="space-y-3 px-4 py-4">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <p className="text-sm font-semibold text-slate-950">
                                    {item.fileName ?? `Immersive video ${index + 1}`}
                                  </p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    Clicking the thumbnail on the public venue page opens the video player inline.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  className="rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-40"
                                  disabled={removeMedia.isPending}
                                  onClick={() => removeMedia.mutate(item.id)}
                                >
                                  Delete
                                </button>
                              </div>

                              <div className="space-y-2">
                                <label className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                                  Thumbnail image
                                </label>
                                <select
                                  className="admin-select"
                                  value={selectedThumbnailMediaId}
                                  disabled={setVideoThumbnail.isPending || imageMediaItems.length === 0}
                                  onChange={(event) =>
                                    setVideoThumbnail.mutate({
                                      mediaId: item.id,
                                      thumbnailMediaId: event.target.value || null,
                                    })
                                  }
                                >
                                  <option value="">Use venue gallery fallback</option>
                                  {imageMediaItems.map((candidate) => (
                                    <option key={candidate.id} value={candidate.id}>
                                      {candidate.fileName ?? `Venue image ${candidate.id.slice(0, 6)}`}
                                    </option>
                                  ))}
                                </select>
                                {!imageMediaItems.length ? (
                                  <p className="text-xs text-slate-500">
                                    Upload at least one venue image in the media library above to assign a custom thumbnail.
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-[12px] border border-dashed border-slate-300 bg-slate-50 px-5 py-6 text-sm leading-6 text-slate-600">
                      No immersive-tour video is attached yet. Upload a video here to enable the public “Real immersive tour” section for this venue.
                    </div>
                  )}
                </div>
              )}
            </AdminFormSection>

            <AdminFormSection
              eyebrow="Policies"
              title="Operational notes"
              description="Capture the operational guidance the team needs during venue review and sales follow-up."
            >
              <AdminField label="Policies" error={errors.policies?.message} className="md:col-span-2">
                <textarea
                  rows={5}
                  className="admin-textarea"
                  placeholder="Outside catering not permitted. Music until 10pm. Decor access from 8am."
                  {...register('policies')}
                />
              </AdminField>
            </AdminFormSection>
          </div>

          <AdminSidePanel
            title={isNew ? 'Create venue' : 'Save venue changes'}
            description="Use quick actions for common publishing steps, then save when the venue is ready."
          >
            <div className="rounded-[12px] border border-slate-200 bg-slate-50/90 p-4">
              <p className="admin-section-title">Quick actions</p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setValue('status', 'PUBLISHED', { shouldDirty: true })}
                  className={quickActionClass(snapshot.status === 'PUBLISHED')}
                >
                  Publish
                </button>
                <button
                  type="button"
                  onClick={() => setValue('status', 'DRAFT', { shouldDirty: true })}
                  className={quickActionClass(snapshot.status === 'DRAFT')}
                >
                  Move to draft
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setValue('status', 'ARCHIVED', { shouldDirty: true });
                    setValue('showOnHome', false, { shouldDirty: true });
                    setValue('homeSortOrder', undefined, { shouldDirty: true });
                  }}
                  className={quickActionClass(snapshot.status === 'ARCHIVED', true)}
                >
                  Archive
                </button>
                <button
                  type="button"
                  onClick={() => setValue('isPartner', !snapshot.isPartner, { shouldDirty: true })}
                  className={quickActionClass(Boolean(snapshot.isPartner))}
                >
                  {snapshot.isPartner ? 'Remove partner tag' : 'Mark as partner'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextValue = !snapshot.showOnHome;
                    setValue('showOnHome', nextValue, { shouldDirty: true });
                    if (nextValue && !snapshot.homeSortOrder) {
                      setValue('homeSortOrder', 1, { shouldDirty: true });
                    }
                    if (!nextValue) {
                      setValue('homeSortOrder', undefined, { shouldDirty: true });
                    }
                  }}
                  className={`${quickActionClass(Boolean(snapshot.showOnHome))} sm:col-span-2`}
                >
                  {snapshot.showOnHome ? 'Remove from homepage' : 'Feature on homepage'}
                </button>
              </div>
            </div>

            <div className="rounded-[12px] border border-slate-200 bg-slate-50/90 p-4">
              <p className="admin-section-title">Live summary</p>
              <div className="mt-4 space-y-3 text-sm text-slate-700">
                <SummaryRow label="Name" value={snapshot.name || 'Untitled venue'} />
                <SummaryRow label="Slug" value={snapshot.slug || 'not-set'} mono />
                <SummaryRow label="Country" value={locationSummary.country} />
                <SummaryRow label="Pincode" value={locationSummary.postalCode} mono />
                <SummaryRow label="State" value={locationSummary.state} />
                <SummaryRow label="City" value={locationSummary.city} />
                <SummaryRow label="Locality" value={locationSummary.locality} />
                <SummaryRow label="Venue type" value={snapshot.venueType || '—'} />
                <SummaryRow label="Capacity" value={capacityLabel(snapshot.capacityMin, snapshot.capacityMax)} />
                <SummaryRow label="Event types" value={snapshot.eventTypes?.join(', ') || '—'} />
              </div>
            </div>

            <div className="rounded-[12px] border border-slate-200 bg-slate-50/90 p-4">
              <p className="admin-section-title">Important guardrails</p>
              <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-600">
                <li>Internal price guidance stays admin-only and does not affect public quote-led copy.</li>
                <li>Availability remains an admin-only concern; nothing here should expose public blocking.</li>
                <li>Save before leaving to keep quick actions and field edits together.</li>
              </ul>
            </div>

            {mutation.isError ? (
              <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                {toErrorMessage(mutation.error, 'Could not save the venue.')}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isSubmitting || mutation.isPending}
              className="admin-btn-primary w-full disabled:cursor-not-allowed disabled:opacity-50"
            >
              <AdminIcon name="checkCircle" className="h-4 w-4" />
              {mutation.isPending ? 'Saving…' : isNew ? 'Create venue' : 'Save changes'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/venues')}
              className="admin-btn-secondary w-full"
            >
              Cancel
            </button>
          </AdminSidePanel>
        </div>
      </form>

      {isRemoveAllImagesOpen ? (
        <AdminModalShell
          eyebrow="Danger zone"
          title="Remove all venue images?"
          subtitle={
            removableImageIds.length === 1
              ? 'This deletes the only image attached to this venue. Videos stay untouched.'
              : `This deletes ${removableImageIds.length} venue images in one go. Videos stay untouched.`
          }
          onClose={() => {
            if (removeAllImages.isPending) return;
            setIsRemoveAllImagesOpen(false);
          }}
          footer={
            <>
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => setIsRemoveAllImagesOpen(false)}
                disabled={removeAllImages.isPending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-danger disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => removeAllImages.mutate()}
                disabled={removeAllImages.isPending || removableImageIds.length === 0}
              >
                {removeAllImages.isPending ? 'Removing…' : 'Yes, remove all images'}
              </button>
            </>
          }
        >
          <div className="space-y-3 text-sm leading-6 text-slate-600">
            <p>
              Use this only when you want to clear every venue image without opening each card one by one.
            </p>
            <p>
              The venue cover and gallery URLs will be recalculated automatically after deletion. Any attached video media will remain available.
            </p>
          </div>
        </AdminModalShell>
      ) : null}
    </AdminPage>
  );
}

function SummaryRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}): JSX.Element {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className={`text-right text-slate-900 ${mono ? 'font-mono break-all' : ''}`}>{value}</span>
    </div>
  );
}

function capacityLabel(min?: number, max?: number): string {
  if (!min && !max) return '—';
  if (min && max) return `${min.toLocaleString('en-IN')} - ${max.toLocaleString('en-IN')}`;
  return `${(min ?? max ?? 0).toLocaleString('en-IN')}`;
}

function posterUrlForMedia(item: AdminVenueMediaItem): string | null {
  return item.variants?.card ?? item.variants?.thumbnail ?? item.url ?? null;
}

function quickActionClass(active: boolean, danger = false): string {
  if (active) {
    return 'rounded-[10px] border border-[var(--accent)] bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(0,113,227,0.28)]';
  }

  if (danger) {
    return 'rounded-[10px] border border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50';
  }

  return 'rounded-[10px] border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50';
}
