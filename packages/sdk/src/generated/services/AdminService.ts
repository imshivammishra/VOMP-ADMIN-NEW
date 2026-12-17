/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class AdminService {
  /**
   * @returns any Paginated audit log read endpoint.
   * @throws ApiError
   */
  public static adminAuditControllerList(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/audit-log',
    });
  }
  /**
   * @returns any Paginated list of message templates.
   * @throws ApiError
   */
  public static adminMessagingControllerListTemplates(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/messaging/templates',
    });
  }
  /**
   * @returns any Create a new message template.
   * @throws ApiError
   */
  public static adminMessagingControllerCreateTemplate(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/templates',
    });
  }
  /**
   * @returns any Single message template.
   * @throws ApiError
   */
  public static adminMessagingControllerGetTemplate({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/messaging/templates/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Update a message template.
   * @throws ApiError
   */
  public static adminMessagingControllerUpdateTemplate({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PUT',
      url: '/api/v1/admin/messaging/templates/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Delete a message template.
   * @throws ApiError
   */
  public static adminMessagingControllerDeleteTemplate({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/messaging/templates/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Render a template with sample variables.
   * @throws ApiError
   */
  public static adminMessagingControllerPreviewTemplate({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/templates/{id}/preview',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Validate recipient rows against template placeholders (no send).
   * @throws ApiError
   */
  public static adminMessagingControllerValidateRecipients(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/recipients/validate',
    });
  }
  /**
   * @returns any Render a template for a single recipient (no send).
   * @throws ApiError
   */
  public static adminMessagingControllerPreviewRecipient(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/preview-recipient',
    });
  }
  /**
   * @returns any Paginated message dispatch log.
   * @throws ApiError
   */
  public static adminMessagingControllerListLogs(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/messaging/logs',
    });
  }
  /**
   * @returns any Message log summary counts.
   * @throws ApiError
   */
  public static adminMessagingControllerLogStats(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/messaging/logs/stats',
    });
  }
  /**
   * @returns any Dispatch a template to multiple recipients.
   * @throws ApiError
   */
  public static adminMessagingControllerBroadcastSend(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/send',
    });
  }
  /**
   * @returns any Send a validated email campaign to a prepared recipient list.
   * @throws ApiError
   */
  public static adminMessagingControllerSendValidatedCampaign(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/messaging/send-validated',
    });
  }
  /**
   * @returns any Paginated newsletter subscribers for admin review.
   * @throws ApiError
   */
  public static adminSubscribersControllerList(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/subscribers',
    });
  }
  /**
   * @returns any Distinct subscriber cities and sources for admin filters.
   * @throws ApiError
   */
  public static adminSubscribersControllerFilterOptions(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/subscribers/filter-options',
    });
  }
  /**
   * @returns any Stream subscribers as a CSV download (not stored server-side).
   * @throws ApiError
   */
  public static adminSubscribersControllerExport(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/subscribers/export',
    });
  }
  /**
   * @returns any Stream eligible (SUBSCRIBED) subscribers as a recipient CSV with placeholder columns (not stored server-side).
   * @throws ApiError
   */
  public static adminSubscribersControllerExportRecipients(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/subscribers/export-recipients',
    });
  }
  /**
   * @returns any Generate a fresh unsubscribe link for a subscriber.
   * @throws ApiError
   */
  public static adminSubscribersControllerGenerateUnsubscribeLink({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/subscribers/{id}/unsubscribe-link',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any A single subscriber, including unsubscribe reason / feedback.
   * @throws ApiError
   */
  public static adminSubscribersControllerGet({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/subscribers/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Update a subscriber status (suppress / unsubscribe / re-subscribe).
   * @throws ApiError
   */
  public static adminSubscribersControllerUpdate({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/subscribers/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Paginated list of countries.
   * @throws ApiError
   */
  public static adminLocationsControllerListCountries(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/countries',
    });
  }
  /**
   * @returns any Country created.
   * @throws ApiError
   */
  public static adminLocationsControllerCreateCountry(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/locations/countries',
    });
  }
  /**
   * @returns any Country updated.
   * @throws ApiError
   */
  public static adminLocationsControllerUpdateCountry({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/locations/countries/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Paginated list of states.
   * @throws ApiError
   */
  public static adminLocationsControllerListStates(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/states',
    });
  }
  /**
   * @returns any State created.
   * @throws ApiError
   */
  public static adminLocationsControllerCreateState(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/locations/states',
    });
  }
  /**
   * @returns any State updated.
   * @throws ApiError
   */
  public static adminLocationsControllerUpdateState({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/locations/states/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Paginated list of cities.
   * @throws ApiError
   */
  public static adminLocationsControllerListCities(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/cities',
    });
  }
  /**
   * @returns any City created.
   * @throws ApiError
   */
  public static adminLocationsControllerCreateCity(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/locations/cities',
    });
  }
  /**
   * @returns any City updated.
   * @throws ApiError
   */
  public static adminLocationsControllerUpdateCity({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/locations/cities/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Paginated list of localities.
   * @throws ApiError
   */
  public static adminLocationsControllerListLocalities(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/localities',
    });
  }
  /**
   * @returns any Locality created.
   * @throws ApiError
   */
  public static adminLocationsControllerCreateLocality(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/locations/localities',
    });
  }
  /**
   * @returns any Locality updated.
   * @throws ApiError
   */
  public static adminLocationsControllerUpdateLocality({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/locations/localities/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Active cascading options for admin forms.
   * @throws ApiError
   */
  public static adminLocationsControllerOptions(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/options',
    });
  }
  /**
   * @returns any Selected cities and order for the public location modal.
   * @throws ApiError
   */
  public static adminLocationsControllerFrontendModalCities(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/locations/frontend-modal-cities',
    });
  }
  /**
   * @returns any Replace the selected public location modal cities.
   * @throws ApiError
   */
  public static adminLocationsControllerUpdateFrontendModalCities(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/locations/frontend-modal-cities',
    });
  }
  /**
   * @returns any Paginated list of venues across all statuses.
   * @throws ApiError
   */
  public static adminVenuesControllerList(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/venues',
    });
  }
  /**
   * @returns any Venue created.
   * @throws ApiError
   */
  public static adminVenuesControllerCreate(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venues',
    });
  }
  /**
   * @returns any Venue detail by id.
   * @throws ApiError
   */
  public static adminVenuesControllerById({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/venues/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Venue updated.
   * @throws ApiError
   */
  public static adminVenuesControllerUpdate({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venues/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Bulk action applied to selected venues.
   * @throws ApiError
   */
  public static adminVenuesControllerBulkAction(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venues/bulk-action',
    });
  }
  /**
   * @returns any Preview sanitized venue rows from a CSV path.
   * @throws ApiError
   */
  public static adminVenuesControllerPreviewImport(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venues/import/preview',
    });
  }
  /**
   * @returns any Import selected venue rows from a CSV path.
   * @throws ApiError
   */
  public static adminVenuesControllerCommitImport(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venues/import/commit',
    });
  }
  /**
   * @returns any Public venue listing filter visibility and order controls.
   * @throws ApiError
   */
  public static adminVenueFiltersControllerListConfig(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/venue-filters/config',
    });
  }
  /**
   * @returns any Replace the public venue listing filter visibility and order controls.
   * @throws ApiError
   */
  public static adminVenueFiltersControllerUpdateConfig(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venue-filters/config',
    });
  }
  /**
   * @returns any Paginated venue filter master list.
   * @throws ApiError
   */
  public static adminVenueFiltersControllerList(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/venue-filters',
    });
  }
  /**
   * @returns any Venue filter option created.
   * @throws ApiError
   */
  public static adminVenueFiltersControllerCreate(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venue-filters',
    });
  }
  /**
   * @returns any Venue filter option updated.
   * @throws ApiError
   */
  public static adminVenueFiltersControllerUpdate({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venue-filters/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Venue filter option deleted.
   * @throws ApiError
   */
  public static adminVenueFiltersControllerDelete({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/venue-filters/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Paginated enquiry submissions for admin review.
   * @throws ApiError
   */
  public static adminEnquiriesControllerList(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/enquiries',
    });
  }
  /**
   * @returns any Distinct contacts (mobile + name) from enquiries for messaging.
   * @throws ApiError
   */
  public static adminEnquiriesControllerContacts({
    limit,
  }: {
    limit: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/enquiries/contacts',
      query: {
        'limit': limit,
      },
    });
  }
  /**
   * @returns any Enquiry detail by id.
   * @throws ApiError
   */
  public static adminEnquiriesControllerById({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/enquiries/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Download an enquiry attachment.
   * @throws ApiError
   */
  public static adminEnquiriesControllerDownloadAttachment({
    id,
    attachmentId,
  }: {
    id: string,
    attachmentId: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/enquiries/{id}/attachments/{attachmentId}/download',
      path: {
        'id': id,
        'attachmentId': attachmentId,
      },
    });
  }
  /**
   * @returns any Updated enquiry status.
   * @throws ApiError
   */
  public static adminEnquiriesControllerTransition({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/enquiries/{id}/transition',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Bulk-update enquiry status. Returns updated and skipped ids.
   * @throws ApiError
   */
  public static adminEnquiriesControllerBulkTransition(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/enquiries/bulk-transition',
    });
  }
  /**
   * @returns any Suggested venues for this enquiry.
   * @throws ApiError
   */
  public static adminEnquiriesControllerSuggestions({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/enquiries/{id}/suggestions',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Generated venue suggestions for this enquiry.
   * @throws ApiError
   */
  public static adminEnquiriesControllerGenerateSuggestions({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/enquiries/{id}/suggestions/generate',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Curated admin-manageable settings.
   * @throws ApiError
   */
  public static adminSettingsControllerList(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings',
    });
  }
  /**
   * @returns any Update one or more curated admin settings.
   * @throws ApiError
   */
  public static adminSettingsControllerUpdate(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/settings',
    });
  }
  /**
   * @returns any Booleans-only readiness snapshot for deployed integrations.
   * @throws ApiError
   */
  public static adminSettingsControllerEnvStatus(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings/env-status',
    });
  }
  /**
   * @returns any Public footer popular cities in display order.
   * @throws ApiError
   */
  public static adminSettingsControllerFooterPopularCities(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings/footer-popular-cities',
    });
  }
  /**
   * @returns any Replace the public footer popular city order.
   * @throws ApiError
   */
  public static adminSettingsControllerUpdateFooterPopularCities(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/settings/footer-popular-cities',
    });
  }
  /**
   * @returns any Configured office cards for the public contact page.
   * @throws ApiError
   */
  public static adminSettingsControllerContactOffices(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings/contact-offices',
    });
  }
  /**
   * @returns any Create a contact office card.
   * @throws ApiError
   */
  public static adminSettingsControllerCreateContactOffice(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/settings/contact-offices',
    });
  }
  /**
   * @returns any Update a contact office card.
   * @throws ApiError
   */
  public static adminSettingsControllerUpdateContactOffice({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/settings/contact-offices/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Delete a contact office card.
   * @throws ApiError
   */
  public static adminSettingsControllerDeleteContactOffice({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/settings/contact-offices/{id}',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Saved campaign landing links for ads operations.
   * @throws ApiError
   */
  public static adminSettingsControllerCampaignLinks(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings/campaign-links',
    });
  }
  /**
   * @returns any Create and save a new campaign landing link.
   * @throws ApiError
   */
  public static adminSettingsControllerCreateCampaignLink(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/settings/campaign-links',
    });
  }
  /**
   * @returns any Activate or deactivate a saved campaign link.
   * @throws ApiError
   */
  public static adminSettingsControllerUpdateCampaignLinkActivation({
    id,
  }: {
    id: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/settings/campaign-links/{id}/activation',
      path: {
        'id': id,
      },
    });
  }
  /**
   * @returns any Runtime readiness and guardrails for the admin SQL runner.
   * @throws ApiError
   */
  public static adminSettingsControllerSqlRunnerStatus(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/settings/sql-runner/status',
    });
  }
  /**
   * @returns any Run a guarded single SQL statement against the configured database.
   * @throws ApiError
   */
  public static adminSettingsControllerRunSql(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/settings/sql-runner',
    });
  }
  /**
   * @returns any List all translation keys and locale values.
   * @throws ApiError
   */
  public static adminI18NControllerListKeys(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/i18n/keys',
    });
  }
  /**
   * @returns any Get translations for one key.
   * @throws ApiError
   */
  public static adminI18NControllerGetKey({
    key,
  }: {
    key: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/i18n/keys/{key}',
      path: {
        'key': key,
      },
    });
  }
  /**
   * @returns any Update one translation key for a locale.
   * @throws ApiError
   */
  public static adminI18NControllerUpdateKey({
    key,
  }: {
    key: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PUT',
      url: '/api/v1/admin/i18n/keys/{key}',
      path: {
        'key': key,
      },
    });
  }
  /**
   * @returns any Create a presigned upload URL for venue media.
   * @throws ApiError
   */
  public static adminMediaControllerPresign(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/media/presign',
    });
  }
  /**
   * @returns any Finalize a previously uploaded media item.
   * @throws ApiError
   */
  public static adminMediaControllerFinalize(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/media/finalize',
    });
  }
  /**
   * @returns any Finalize an image uploaded for an email template.
   * @throws ApiError
   */
  public static adminMediaControllerFinalizeEmailImage(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/media/email-image/finalize',
    });
  }
  /**
   * @returns any List venue media items for admin management.
   * @throws ApiError
   */
  public static adminMediaControllerListVenueMedia({
    venueId,
  }: {
    venueId: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/venues/{venueId}/media',
      path: {
        'venueId': venueId,
      },
    });
  }
  /**
   * @returns any Attach a ready media item to a venue.
   * @throws ApiError
   */
  public static adminMediaControllerAttachVenueMedia({
    venueId,
  }: {
    venueId: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/venues/{venueId}/media',
      path: {
        'venueId': venueId,
      },
    });
  }
  /**
   * @returns any Update venue media order.
   * @throws ApiError
   */
  public static adminMediaControllerReorderVenueMedia({
    venueId,
  }: {
    venueId: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venues/{venueId}/media/order',
      path: {
        'venueId': venueId,
      },
    });
  }
  /**
   * @returns any Set the cover media for a venue.
   * @throws ApiError
   */
  public static adminMediaControllerSetVenueCover({
    venueId,
  }: {
    venueId: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venues/{venueId}/media/cover',
      path: {
        'venueId': venueId,
      },
    });
  }
  /**
   * @returns any Assign an immersive-tour thumbnail image to a venue video.
   * @throws ApiError
   */
  public static adminMediaControllerSetVenueVideoThumbnail({
    venueId,
    mediaId,
  }: {
    venueId: string,
    mediaId: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/admin/venues/{venueId}/media/{mediaId}/video-thumbnail',
      path: {
        'venueId': venueId,
        'mediaId': mediaId,
      },
    });
  }
  /**
   * @returns any Delete all image media items for a venue.
   * @throws ApiError
   */
  public static adminMediaControllerDeleteVenueImages({
    venueId,
  }: {
    venueId: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/venues/{venueId}/media/images',
      path: {
        'venueId': venueId,
      },
    });
  }
  /**
   * @returns any Delete a venue media item.
   * @throws ApiError
   */
  public static adminMediaControllerDeleteVenueMedia({
    venueId,
    mediaId,
  }: {
    venueId: string,
    mediaId: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/admin/venues/{venueId}/media/{mediaId}',
      path: {
        'venueId': venueId,
        'mediaId': mediaId,
      },
    });
  }
  /**
   * @returns any Aggregated KPI cards + recent activity feed.
   * @throws ApiError
   */
  public static adminDashboardControllerGet(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/admin/dashboard',
    });
  }
}
