// Developed by Builtify.

/**
 * Typed wrappers around the generated client.
 *
 * The auto-generated services don't carry request bodies/query params for
 * controllers whose Zod schemas aren't yet exposed via @ApiBody/@ApiQuery
 * decorators. Until those decorators are added on the API side, this file
 * provides hand-typed wrappers so callers in apps/web and apps/admin can
 * consume the API with end-to-end types from @vomp/types.
 *
 * Per ADR-0008 — frontends call the API only via @vomp/sdk.
 */
import type {
  AdminAuditLogQuery,
  AdminDashboard,
  AdminEnquiryBulkTransition,
  AdminEnquiryBulkTransitionResult,
  AdminEnquiryListQuery,
  AdminEnquiryTransition,
  AdminCampaignLink,
  AdminCampaignLinkActivation,
  AdminCampaignLinkCreate,
  AdminCampaignLinkListResponse,
  AdminLogin,
  AdminLocationCity,
  AdminLocationCityCreate,
  AdminLocationCityListQuery,
  AdminLocationCityUpdate,
  AdminLocationCountry,
  AdminLocationCountryCreate,
  AdminLocationCountryListQuery,
  AdminLocationCountryUpdate,
  AdminLocationLocality,
  AdminLocationLocalityCreate,
  AdminLocationLocalityListQuery,
  AdminLocationLocalityUpdate,
  AdminLocationOptionsQuery,
  AdminLocationOptionsResponse,
  AdminLocationState,
  AdminLocationStateCreate,
  AdminLocationStateListQuery,
  AdminLocationStateUpdate,
  AdminFrontendLocationModalConfig,
  AdminFrontendLocationModalConfigUpdate,
  AdminI18nListQuery,
  AdminI18nListResponse,
  AdminI18nUpdate,
  AdminEmailImageFinalizeResponse,
  AdminMediaFinalize,
  AdminMediaPresign,
  AdminMediaPresignResponse,
  AdminVenueCreate,
  AdminVenueBulkActionRequest,
  AdminVenueBulkActionResult,
  AdminVenueDetail,
  AdminVenueImportCommitRequest,
  AdminVenueImportCommitResult,
  AdminVenueImportPreviewRequest,
  AdminVenueImportPreviewResponse,
  AdminVenueFilterCreate,
  AdminVenueFilterControlsResponse,
  AdminVenueFilterControlsUpdate,
  AdminVenueFilterListQuery,
  AdminVenueFilterUpdate,
  AdminVenueListQuery,
  AdminVenueMediaAttach,
  AdminVenueMediaItem,
  AdminVenueMediaListResponse,
  AdminVenueMediaReorder,
  AdminVenueMediaSetCover,
  AdminVenueMediaSetVideoThumbnail,
  AdminVenueSummary,
  AdminVenueUpdate,
  AuditLogEntry,
  CreateEnquiry,
  CreatePriceBeatChallenge,
  Enquiry,
  EnquiryVenueSuggestionListResponse,
  HomeVenueListQuery,
  HomeVenueGalleryQuery,
  HomeVenueGalleryResponse,
  I18nKeyTranslations,
  OtpRequest,
  OtpVerify,
  PriceBeatQuotationPresign,
  PriceBeatQuotationPresignResponse,
  PriceBeatRecentChallengeListResponse,
  PublicSettings,
  PublicVenueCitiesQuery,
  PublicVenueCitiesResponse,
  PublicVenueFiltersQuery,
  PublicVenueFiltersResponse,
  Session,
  AdminSettingsResponse,
  AdminSettingsUpdate,
  ContactOffice,
  ContactOfficeCreate,
  ContactOfficesResponse,
  ContactOfficeUpdate,
  AdminEnvironmentStatus,
  FooterPopularCitiesResponse,
  FooterPopularCitiesUpdate,
  PublicLocationModalCitiesResponse,
  PublicLocationCitiesQuery,
  PublicLocationCitySearchQuery,
  AdminSqlRunnerRequest,
  AdminSqlRunnerResponse,
  AdminSqlRunnerStatus,
  Reel,
  ReelsListResponse,
  ReelBulkCreate,
  ReelBulkCreateResult,
  ReelCreate,
  ReelReorder,
  ReelUpdate,
  TranslationDictionary,
  VenueDetail,
  VenueFilterOption,
  VenueListQuery,
  VenueSummary,
  PublicSettingsQuery,
  VisitorLocationPreferenceUpsert,
  VisitorLocationSession,
  // Messaging
  AdminMessageTemplateListQuery,
  AdminMessageTemplateListResponse,
  AdminMessageTemplateCreate,
  AdminMessageTemplateUpdate,
  AdminTemplatePreview,
  AdminTemplatePreviewResult,
  AdminMessageLogListQuery,
  AdminMessageLogListResponse,
  AdminMessageLogStatsQuery,
  AdminMessageLogStatsResponse,
  MessageTemplate,
  AdminMessageSend,
  AdminMessageSendResult,
  RecipientValidateRequest,
  RecipientValidateResult,
  RecipientPreviewRequest,
  RecipientPreviewResult,
  CampaignSendRequest,
  CampaignSendResult,
  EnquiryContact,
  // Subscribers
  AdminSubscriberFilterOptionsResponse,
  AdminSubscriberExportQuery,
  AdminSubscriberExportRecipients,
  AdminSubscriberListQuery,
  AdminSubscriberUnsubscribeLinkResult,
  AdminSubscriberUpdate,
  CreateSubscriber,
  SubmitUnsubscribe,
  SubmitUnsubscribeResult,
  SubscribeResult,
  Subscriber,
  UnsubscribeVerifyResult,
} from '@vomp/types';

import { getHeaders, request as __request } from './generated/core/request';
import { OpenAPI } from './generated/core/OpenAPI';

export interface ApiClientConfig {
  baseUrl?: string;
  token?: string;
  getAccessToken?: () => string | null | undefined;
  withCredentials?: boolean;
}

export function configureApiClient(config: ApiClientConfig): void {
  if (config.baseUrl !== undefined) {
    OpenAPI.BASE = config.baseUrl.replace(/\/$/, '');
  }
  if (config.token !== undefined) {
    OpenAPI.TOKEN = config.token;
  }
  if (config.getAccessToken !== undefined) {
    OpenAPI.TOKEN = async () => config.getAccessToken?.() ?? '';
  }
  if (config.withCredentials !== undefined) {
    OpenAPI.WITH_CREDENTIALS = config.withCredentials;
  }
}

interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export const api = {
  // ---------- auth ----------
  requestOtp: (body: OtpRequest) =>
    __request<{ cooldownSeconds: number }>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/auth/otp/request',
      body,
      mediaType: 'application/json',
    }),

  verifyOtp: (body: OtpVerify) =>
    __request<Session>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/auth/otp/verify',
      body,
      mediaType: 'application/json',
    }),

  adminLogin: (body: AdminLogin) =>
    __request<Session>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/auth/login',
      body,
      mediaType: 'application/json',
    }),

  adminRefresh: () =>
    __request<Session>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/auth/refresh',
    }),

  adminLogout: () =>
    __request<void>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/auth/logout',
    }),

  adminChangePassword: (body: { currentPassword: string; newPassword: string }) =>
    __request<void>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/auth/change-password',
      body,
      mediaType: 'application/json',
    }),

  refresh: () =>
    __request<{ accessToken: string }>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/auth/refresh',
    }),

  logout: () =>
    __request<void>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/auth/logout',
    }),

  // ---------- users ----------
  me: () =>
    __request<Session['user']>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/users/me',
    }),

  updateMe: (body: { name?: string; email?: string }) =>
    __request<Session['user']>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/users/me',
      body,
      mediaType: 'application/json',
    }),

  linkVisitorLocationSession: (sessionId: string) =>
    __request<void>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/users/me/location-session',
      body: { sessionId },
      mediaType: 'application/json',
    }),

  // ---------- venues (public) ----------
  listVenues: (query: Partial<VenueListQuery> = {}) =>
    __request<Paginated<VenueSummary>>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/venues',
      query: query as Record<string, unknown>,
    }),

  getVenue: (slug: string, query: Partial<Pick<VenueListQuery, 'countryCode'>> = {}) =>
    __request<VenueDetail>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/venues/{slug}',
      path: { slug },
      query: query as Record<string, unknown>,
    }),

  homeVenues: (query: Partial<HomeVenueListQuery> = {}) =>
    __request<Paginated<VenueSummary>>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/venues/home',
      query: query as Record<string, unknown>,
    }),

  homeVenueGallery: (query: Partial<HomeVenueGalleryQuery> = {}) =>
    __request<HomeVenueGalleryResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/venues/home/gallery',
      query: query as Record<string, unknown>,
    }),

  venueCities: (query: Partial<PublicVenueCitiesQuery> = {}) =>
    __request<PublicVenueCitiesResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/venues/cities',
      query: query as Record<string, unknown>,
    }),

  venueFilters: (query: Partial<PublicVenueFiltersQuery> = {}) =>
    __request<PublicVenueFiltersResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/venues/filters',
      query: query as Record<string, unknown>,
    }),

  publicLocationCities: (query: Partial<PublicLocationCitiesQuery> = {}) =>
    __request<PublicLocationModalCitiesResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/public/location/cities',
      query: query as Record<string, unknown>,
    }),

  publicLocationCitySearch: (query: string | Partial<PublicLocationCitySearchQuery>) =>
    __request<{ items: string[] }>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/public/location/city-search',
      query:
        typeof query === 'string'
          ? { q: query }
          : (query as Record<string, unknown>),
    }),

  getVisitorLocationSession: async (sessionId: string) =>
    (
      await __request<VisitorLocationSession | null | undefined>(OpenAPI, {
        method: 'GET',
        url: '/api/v1/public/location/sessions/{sessionId}',
        path: { sessionId },
      })
    ) ?? null,

  upsertVisitorLocationSession: (body: VisitorLocationPreferenceUpsert) =>
    __request<VisitorLocationSession>(OpenAPI, {
      method: 'PUT',
      url: '/api/v1/public/location/sessions',
      body,
      mediaType: 'application/json',
    }),

  clearVisitorLocationSession: (sessionId: string) =>
    __request<void>(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/public/location/sessions/{sessionId}',
      path: { sessionId },
    }),

  // ---------- i18n ----------
  publicI18n: (locale = 'en') =>
    __request<TranslationDictionary>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/public/i18n',
      query: { locale },
    }),

  publicSettings: (query: Partial<PublicSettingsQuery> = {}) =>
    __request<PublicSettings>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/public/settings',
      query: query as Record<string, unknown>,
    }),

  // ---------- enquiries (public quote/lead forms) ----------
  submitEnquiry: (body: CreateEnquiry) =>
    __request<Enquiry>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/enquiries',
      body,
      mediaType: 'application/json',
    }),

  presignPriceBeatQuotationUpload: (body: PriceBeatQuotationPresign) =>
    __request<PriceBeatQuotationPresignResponse>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/enquiries/price-beat/quotation/presign',
      body,
      mediaType: 'application/json',
    }),

  submitPriceBeatChallenge: (body: CreatePriceBeatChallenge) =>
    __request<Enquiry>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/enquiries/price-beat',
      body,
      mediaType: 'application/json',
    }),

  listRecentPriceBeatChallenges: (limit: number = 10) =>
    __request<PriceBeatRecentChallengeListResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/enquiries/price-beat/recent',
      query: { limit },
    }),

  // ---------- admin: enquiries ----------
  adminListEnquiries: (query: Partial<AdminEnquiryListQuery> = {}) =>
    __request<Paginated<Enquiry>>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/enquiries',
      query: query as Record<string, unknown>,
    }),

  adminGetEnquiry: (id: string) =>
    __request<Enquiry>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/enquiries/{id}',
      path: { id },
    }),

  adminDeleteEnquiry: (id: string) =>
    __request<void>(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/enquiries/{id}',
      path: { id },
    }),

  adminDownloadEnquiryAttachment: async (enquiryId: string, attachmentId: string) => {
    const url = `/api/v1/admin/enquiries/${encodeURIComponent(enquiryId)}/attachments/${encodeURIComponent(
      attachmentId,
    )}/download`;
    const headers = await getHeaders(OpenAPI, { method: 'GET', url });
    const response = await fetch(`${OpenAPI.BASE}${url}`, {
      method: 'GET',
      headers,
      credentials: OpenAPI.WITH_CREDENTIALS ? OpenAPI.CREDENTIALS : undefined,
    });
    if (!response.ok) {
      const error = new Error(`Attachment download failed (${response.status})`) as Error & {
        status: number;
        url: string;
      };
      error.status = response.status;
      error.url = url;
      throw error;
    }
    const blob = await response.blob();
    return {
      blob,
      fileName: fileNameFromContentDisposition(response.headers.get('Content-Disposition')) ?? 'quotation',
      contentType: response.headers.get('Content-Type') ?? blob.type,
    };
  },

  adminTransitionEnquiry: (id: string, body: AdminEnquiryTransition) =>
    __request<Enquiry>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/enquiries/{id}/transition',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  adminBulkTransitionEnquiries: (body: AdminEnquiryBulkTransition) =>
    __request<AdminEnquiryBulkTransitionResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/enquiries/bulk-transition',
      body,
      mediaType: 'application/json',
    }),

  adminListEnquirySuggestions: (id: string) =>
    __request<EnquiryVenueSuggestionListResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/enquiries/{id}/suggestions',
      path: { id },
    }),

  adminGenerateEnquirySuggestions: (id: string) =>
    __request<EnquiryVenueSuggestionListResponse>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/enquiries/{id}/suggestions/generate',
      path: { id },
    }),

  // ---------- admin: venues ----------
  adminListVenues: (query: Partial<AdminVenueListQuery> = {}) =>
    __request<Paginated<AdminVenueSummary>>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/venues',
      query: query as Record<string, unknown>,
    }),

  adminGetVenue: (id: string) =>
    __request<AdminVenueDetail>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/venues/{id}',
      path: { id },
    }),

  adminCreateVenue: (body: AdminVenueCreate) =>
    __request<AdminVenueDetail>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venues',
      body,
      mediaType: 'application/json',
    }),

  adminUpdateVenue: (id: string, body: AdminVenueUpdate) =>
    __request<AdminVenueDetail>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venues/{id}',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  adminDeleteVenue: (id: string) =>
    __request<void>(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/venues/{id}',
      path: { id },
    }),

  adminBulkVenueAction: (body: AdminVenueBulkActionRequest) =>
    __request<AdminVenueBulkActionResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venues/bulk-action',
      body,
      mediaType: 'application/json',
    }),

  adminPreviewVenueImport: (body: AdminVenueImportPreviewRequest) =>
    __request<AdminVenueImportPreviewResponse>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venues/import/preview',
      body,
      mediaType: 'application/json',
    }),

  adminCommitVenueImport: (body: AdminVenueImportCommitRequest) =>
    __request<AdminVenueImportCommitResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venues/import/commit',
      body,
      mediaType: 'application/json',
    }),

  adminListVenueFilters: (query: Partial<AdminVenueFilterListQuery> = {}) =>
    __request<Paginated<VenueFilterOption>>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/venue-filters',
      query: query as Record<string, unknown>,
    }),

  adminCreateVenueFilter: (body: AdminVenueFilterCreate) =>
    __request<VenueFilterOption>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venue-filters',
      body,
      mediaType: 'application/json',
    }),

  adminUpdateVenueFilter: (id: string, body: AdminVenueFilterUpdate) =>
    __request<VenueFilterOption>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venue-filters/{id}',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  adminDeleteVenueFilter: (id: string) =>
    __request<void>(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/venue-filters/{id}',
      path: { id },
    }),

  adminListVenueFilterControls: () =>
    __request<AdminVenueFilterControlsResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/venue-filters/config',
    }),

  updateAdminVenueFilterControls: (body: AdminVenueFilterControlsUpdate) =>
    __request<AdminVenueFilterControlsResponse>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venue-filters/config',
      body,
      mediaType: 'application/json',
    }),

  // ---------- admin: locations ----------
  adminListLocationCountries: (query: Partial<AdminLocationCountryListQuery> = {}) =>
    __request<Paginated<AdminLocationCountry>>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/countries',
      query: query as Record<string, unknown>,
    }),

  adminCreateLocationCountry: (body: AdminLocationCountryCreate) =>
    __request<AdminLocationCountry>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/locations/countries',
      body,
      mediaType: 'application/json',
    }),

  adminUpdateLocationCountry: (id: string, body: AdminLocationCountryUpdate) =>
    __request<AdminLocationCountry>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/locations/countries/{id}',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  adminListLocationStates: (query: Partial<AdminLocationStateListQuery> = {}) =>
    __request<Paginated<AdminLocationState>>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/states',
      query: query as Record<string, unknown>,
    }),

  adminCreateLocationState: (body: AdminLocationStateCreate) =>
    __request<AdminLocationState>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/locations/states',
      body,
      mediaType: 'application/json',
    }),

  adminUpdateLocationState: (id: string, body: AdminLocationStateUpdate) =>
    __request<AdminLocationState>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/locations/states/{id}',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  adminListLocationCities: (query: Partial<AdminLocationCityListQuery> = {}) =>
    __request<Paginated<AdminLocationCity>>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/cities',
      query: query as Record<string, unknown>,
    }),

  adminCreateLocationCity: (body: AdminLocationCityCreate) =>
    __request<AdminLocationCity>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/locations/cities',
      body,
      mediaType: 'application/json',
    }),

  adminUpdateLocationCity: (id: string, body: AdminLocationCityUpdate) =>
    __request<AdminLocationCity>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/locations/cities/{id}',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  adminListLocationLocalities: (query: Partial<AdminLocationLocalityListQuery> = {}) =>
    __request<Paginated<AdminLocationLocality>>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/localities',
      query: query as Record<string, unknown>,
    }),

  adminCreateLocationLocality: (body: AdminLocationLocalityCreate) =>
    __request<AdminLocationLocality>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/locations/localities',
      body,
      mediaType: 'application/json',
    }),

  adminUpdateLocationLocality: (id: string, body: AdminLocationLocalityUpdate) =>
    __request<AdminLocationLocality>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/locations/localities/{id}',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  adminLocationOptions: (query: Partial<AdminLocationOptionsQuery> = {}) =>
    __request<AdminLocationOptionsResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/options',
      query: query as Record<string, unknown>,
    }),

  adminFrontendLocationModalCities: () =>
    __request<AdminFrontendLocationModalConfig>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/frontend-modal-cities',
    }),

  updateAdminFrontendLocationModalCities: (body: AdminFrontendLocationModalConfigUpdate) =>
    __request<AdminFrontendLocationModalConfig>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/locations/frontend-modal-cities',
      body,
      mediaType: 'application/json',
    }),

  // ---------- admin: venue media ----------
  adminPresignMediaUpload: (body: AdminMediaPresign) =>
    __request<AdminMediaPresignResponse>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/media/presign',
      body,
      mediaType: 'application/json',
    }),

  adminFinalizeMediaUpload: (body: AdminMediaFinalize) =>
    __request<AdminVenueMediaItem>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/media/finalize',
      body,
      mediaType: 'application/json',
    }),

  adminFinalizeEmailImage: (body: AdminMediaFinalize) =>
    __request<AdminEmailImageFinalizeResponse>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/media/email-image/finalize',
      body,
      mediaType: 'application/json',
    }),

  adminListVenueMedia: (venueId: string) =>
    __request<AdminVenueMediaListResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/venues/{venueId}/media',
      path: { venueId },
    }),

  adminAttachVenueMedia: (venueId: string, body: AdminVenueMediaAttach) =>
    __request<AdminVenueMediaListResponse>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venues/{venueId}/media',
      path: { venueId },
      body,
      mediaType: 'application/json',
    }),

  adminReorderVenueMedia: (venueId: string, body: AdminVenueMediaReorder) =>
    __request<AdminVenueMediaListResponse>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venues/{venueId}/media/order',
      path: { venueId },
      body,
      mediaType: 'application/json',
    }),

  adminSetVenueCoverMedia: (venueId: string, body: AdminVenueMediaSetCover) =>
    __request<AdminVenueMediaListResponse>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venues/{venueId}/media/cover',
      path: { venueId },
      body,
      mediaType: 'application/json',
    }),

  adminSetVenueVideoThumbnail: (
    venueId: string,
    mediaId: string,
    body: AdminVenueMediaSetVideoThumbnail,
  ) =>
    __request<AdminVenueMediaListResponse>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venues/{venueId}/media/{mediaId}/video-thumbnail',
      path: { venueId, mediaId },
      body,
      mediaType: 'application/json',
    }),

  adminDeleteVenueMedia: (venueId: string, mediaId: string) =>
    __request<AdminVenueMediaListResponse>(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/venues/{venueId}/media/{mediaId}',
      path: { venueId, mediaId },
    }),

  adminDeleteVenueImages: (venueId: string) =>
    __request<AdminVenueMediaListResponse>(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/venues/{venueId}/media/images',
      path: { venueId },
    }),

  // ---------- admin: i18n ----------
  adminListI18nKeys: (query: Partial<AdminI18nListQuery> = {}) =>
    __request<AdminI18nListResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/i18n/keys',
      query: query as Record<string, unknown>,
    }),

  adminGetI18nKey: (key: string) =>
    __request<I18nKeyTranslations>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/i18n/keys/{key}',
      path: { key },
    }),

  adminUpdateI18nKey: (key: string, body: AdminI18nUpdate) =>
    __request<I18nKeyTranslations>(OpenAPI, {
      method: 'PUT',
      url: '/api/v1/admin/i18n/keys/{key}',
      path: { key },
      body,
      mediaType: 'application/json',
    }),

  // ---------- admin: audit log ----------
  adminAuditLog: (query: Partial<AdminAuditLogQuery> = {}) =>
    __request<Paginated<AuditLogEntry>>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/audit-log',
      query: query as Record<string, unknown>,
    }),

  // ---------- admin: dashboard ----------
  adminDashboard: () =>
    __request<AdminDashboard>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/dashboard',
    }),

  // ---------- admin: settings ----------
  // ---------- reels (public) ----------
  publicReels: () =>
    __request<ReelsListResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/public/reels',
    }),

  // ---------- admin: reels ----------
  adminListReels: () =>
    __request<ReelsListResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/reels',
    }),

  adminCreateReel: (body: ReelCreate) =>
    __request<Reel>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/reels',
      body,
      mediaType: 'application/json',
    }),

  adminBulkCreateReels: (body: ReelBulkCreate) =>
    __request<ReelBulkCreateResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/reels/bulk',
      body,
      mediaType: 'application/json',
    }),

  adminUpdateReel: (id: string, body: ReelUpdate) =>
    __request<Reel>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/reels/{id}',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  adminDeleteReel: (id: string) =>
    __request<void>(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/reels/{id}',
      path: { id },
    }),

  adminReorderReels: (body: ReelReorder) =>
    __request<ReelsListResponse>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/reels/reorder',
      body,
      mediaType: 'application/json',
    }),

  adminSettings: () =>
    __request<AdminSettingsResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings',
    }),

  updateAdminSettings: (body: AdminSettingsUpdate) =>
    __request<AdminSettingsResponse>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/settings',
      body,
      mediaType: 'application/json',
    }),

  adminSettingsEnvStatus: () =>
    __request<AdminEnvironmentStatus>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings/env-status',
    }),

  adminSqlRunnerStatus: () =>
    __request<AdminSqlRunnerStatus>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings/sql-runner/status',
    }),

  adminRunSqlQuery: (body: AdminSqlRunnerRequest) =>
    __request<AdminSqlRunnerResponse>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/settings/sql-runner',
      body,
      mediaType: 'application/json',
    }),

  adminCampaignLinks: () =>
    __request<AdminCampaignLinkListResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings/campaign-links',
    }),

  adminFooterPopularCities: () =>
    __request<FooterPopularCitiesResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings/footer-popular-cities',
    }),

  updateAdminFooterPopularCities: (body: FooterPopularCitiesUpdate) =>
    __request<FooterPopularCitiesResponse>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/settings/footer-popular-cities',
      body,
      mediaType: 'application/json',
    }),

  adminContactOffices: () =>
    __request<ContactOfficesResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings/contact-offices',
    }),

  createAdminContactOffice: (body: ContactOfficeCreate) =>
    __request<ContactOffice>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/settings/contact-offices',
      body,
      mediaType: 'application/json',
    }),

  updateAdminContactOffice: (id: string, body: ContactOfficeUpdate) =>
    __request<ContactOffice>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/settings/contact-offices/{id}',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  deleteAdminContactOffice: (id: string) =>
    __request<void>(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/settings/contact-offices/{id}',
      path: { id },
    }),

  createAdminCampaignLink: (body: AdminCampaignLinkCreate) =>
    __request<AdminCampaignLink>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/settings/campaign-links',
      body,
      mediaType: 'application/json',
    }),

  updateAdminCampaignLinkActivation: (id: string, body: AdminCampaignLinkActivation) =>
    __request<AdminCampaignLink>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/settings/campaign-links/{id}/activation',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  // ---------- admin: messaging templates ----------
  adminListMessageTemplates: (query: Partial<AdminMessageTemplateListQuery> = {}) =>
    __request<AdminMessageTemplateListResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/messaging/templates',
      query: query as Record<string, unknown>,
    }),

  adminGetMessageTemplate: (id: string) =>
    __request<MessageTemplate>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/messaging/templates/{id}',
      path: { id },
    }),

  adminCreateMessageTemplate: (body: AdminMessageTemplateCreate) =>
    __request<MessageTemplate>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/templates',
      body,
      mediaType: 'application/json',
    }),

  adminUpdateMessageTemplate: (id: string, body: AdminMessageTemplateUpdate) =>
    __request<MessageTemplate>(OpenAPI, {
      method: 'PUT',
      url: '/api/v1/admin/messaging/templates/{id}',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  adminDeleteMessageTemplate: (id: string) =>
    __request<void>(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/messaging/templates/{id}',
      path: { id },
    }),

  adminPreviewMessageTemplate: (id: string, body: AdminTemplatePreview) =>
    __request<AdminTemplatePreviewResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/templates/{id}/preview',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  // ---------- admin: recipient preparation (Phase 4, no send) ----------
  adminValidateRecipients: (body: RecipientValidateRequest) =>
    __request<RecipientValidateResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/recipients/validate',
      body,
      mediaType: 'application/json',
    }),

  adminPreviewRecipient: (body: RecipientPreviewRequest) =>
    __request<RecipientPreviewResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/preview-recipient',
      body,
      mediaType: 'application/json',
    }),

  // ---------- admin: message logs ----------
  adminListMessageLogs: (query: Partial<AdminMessageLogListQuery> = {}) =>
    __request<AdminMessageLogListResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/messaging/logs',
      query: query as Record<string, unknown>,
    }),

  adminMessageLogStats: (query: Partial<AdminMessageLogStatsQuery> = {}) =>
    __request<AdminMessageLogStatsResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/messaging/logs/stats',
      query: query as Record<string, unknown>,
    }),

  // ---------- admin: broadcast send ----------
  adminSendMessage: (body: AdminMessageSend) =>
    __request<AdminMessageSendResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/send',
      body,
      mediaType: 'application/json',
    }),

  // ---------- admin: validated campaign send (Phase 5) ----------
  adminSendValidatedCampaign: (body: CampaignSendRequest) =>
    __request<CampaignSendResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/send-validated',
      body,
      mediaType: 'application/json',
    }),

  // ---------- admin: enquiry contacts for messaging ----------
  adminGetEnquiryContacts: (limit?: number) =>
    __request<EnquiryContact[]>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/enquiries/contacts',
      query: limit !== undefined ? { limit } : undefined,
    }),

  // ---------- public: subscribers ----------
  publicSubscribe: (body: CreateSubscriber) =>
    __request<SubscribeResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/subscribers',
      body,
      mediaType: 'application/json',
    }),

  publicVerifyUnsubscribe: (token: string) =>
    __request<UnsubscribeVerifyResult>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/subscribers/unsubscribe/verify',
      query: { token },
    }),

  publicUnsubscribe: (body: SubmitUnsubscribe) =>
    __request<SubmitUnsubscribeResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/subscribers/unsubscribe',
      body,
      mediaType: 'application/json',
    }),

  // ---------- admin: subscribers ----------
  adminListSubscribers: (query: Partial<AdminSubscriberListQuery> = {}) =>
    __request<Paginated<Subscriber>>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/subscribers',
      query: query as Record<string, unknown>,
    }),

  adminSubscriberFilterOptions: () =>
    __request<AdminSubscriberFilterOptionsResponse>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/subscribers/filter-options',
    }),

  adminGetSubscriber: (id: string) =>
    __request<Subscriber>(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/subscribers/{id}',
      path: { id },
    }),

  adminGenerateSubscriberUnsubscribeLink: (id: string) =>
    __request<AdminSubscriberUnsubscribeLinkResult>(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/subscribers/{id}/unsubscribe-link',
      path: { id },
    }),

  adminUpdateSubscriber: (id: string, body: AdminSubscriberUpdate) =>
    __request<Subscriber>(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/subscribers/{id}',
      path: { id },
      body,
      mediaType: 'application/json',
    }),

  adminExportSubscribers: async (query: Partial<AdminSubscriberExportQuery> = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params.set(key, String(value));
      }
    }
    const qs = params.toString();
    const url = `/api/v1/admin/subscribers/export${qs ? `?${qs}` : ''}`;
    const headers = await getHeaders(OpenAPI, { method: 'GET', url });
    const response = await fetch(`${OpenAPI.BASE}${url}`, {
      method: 'GET',
      headers,
      credentials: OpenAPI.WITH_CREDENTIALS ? OpenAPI.CREDENTIALS : undefined,
    });
    if (!response.ok) {
      const error = new Error(`Subscriber export failed (${response.status})`) as Error & {
        status: number;
        url: string;
      };
      error.status = response.status;
      error.url = url;
      throw error;
    }
    const blob = await response.blob();
    return {
      blob,
      fileName:
        fileNameFromContentDisposition(response.headers.get('Content-Disposition')) ??
        'subscribers.csv',
      contentType: response.headers.get('Content-Type') ?? blob.type,
    };
  },

  adminExportSubscriberRecipients: async (body: AdminSubscriberExportRecipients) => {
    const url = '/api/v1/admin/subscribers/export-recipients';
    const headers = await getHeaders(OpenAPI, {
      method: 'POST',
      url,
      body,
      mediaType: 'application/json',
    });
    const response = await fetch(`${OpenAPI.BASE}${url}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      credentials: OpenAPI.WITH_CREDENTIALS ? OpenAPI.CREDENTIALS : undefined,
    });
    if (!response.ok) {
      const problem = await readProblemBody(response);
      const error = new Error(problem.message ?? `Recipient export failed (${response.status})`) as Error & {
        status: number;
        url: string;
        body?: unknown;
      };
      error.status = response.status;
      error.url = url;
      error.body = problem.body;
      throw error;
    }
    const blob = await response.blob();
    return {
      blob,
      fileName:
        fileNameFromContentDisposition(response.headers.get('Content-Disposition')) ??
        'recipients.csv',
      contentType: response.headers.get('Content-Type') ?? blob.type,
    };
  },
};

export type Api = typeof api;

/**
 * Reads an error response body that may be RFC 7807 `application/problem+json`
 * (or plain JSON / text) and derives a human-readable message plus the raw body
 * so callers can surface a meaningful toast instead of a generic failure.
 */
async function readProblemBody(
  response: Response,
): Promise<{ message?: string; body?: unknown }> {
  try {
    const text = await response.text();
    if (!text) return {};
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const detail =
        typeof parsed.detail === 'string'
          ? parsed.detail
          : typeof parsed.title === 'string'
            ? parsed.title
            : typeof parsed.message === 'string'
              ? parsed.message
              : undefined;
      const firstError =
        Array.isArray(parsed.errors) && typeof parsed.errors[0] === 'string'
          ? (parsed.errors[0] as string)
          : undefined;
      return { message: detail ?? firstError, body: parsed };
    } catch {
      return { message: text, body: text };
    }
  } catch {
    return {};
  }
}

function fileNameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const utf8Match = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }
  const quotedMatch = header.match(/filename="([^"]+)"/i);
  if (quotedMatch?.[1]) return quotedMatch[1];
  const plainMatch = header.match(/filename=([^;]+)/i);
  return plainMatch?.[1]?.trim() ?? null;
}
