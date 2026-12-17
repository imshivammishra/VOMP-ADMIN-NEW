// DB row → API response mappers. Every function returns plain JSON matching the
// schemas the admin SPA expects from @vomp/types.

import { parseJson } from './db.mjs';
import { mediaUrl } from './media-utils.mjs';

export const VENUE_SELECT = `
  SELECT v.*,
         c.code AS country_code,
         c.name AS country_name,
         s.name AS state_name,
         ci.name AS city_name,
         l.name AS locality_name
  FROM venues v
  LEFT JOIN location_countries c ON c.id = v.location_country_id
  LEFT JOIN location_states s ON s.id = v.location_state_id
  LEFT JOIN location_cities ci ON ci.id = v.location_city_id
  LEFT JOIN location_localities l ON l.id = v.location_locality_id
`;

export function makeSerializers(db, baseUrl) {
  const urlFor = (key) => (key ? mediaUrl(baseUrl, key) : null);

  function mediaStorageUrl(mediaId) {
    if (!mediaId) return null;
    const media = db.get('SELECT storage_key, state FROM venue_media WHERE id = ?', mediaId);
    if (!media || media.state !== 'READY') return null;
    return urlFor(media.storage_key);
  }

  // ── locations ─────────────────────────────────────────────────────────────
  function locationCountry(row) {
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      slug: row.slug,
      flagMediaId: row.flag_media_id ?? null,
      flagIconUrl: mediaStorageUrl(row.flag_media_id),
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function locationState(row) {
    return {
      id: row.id,
      countryId: row.country_id,
      countryName: row.country_name ?? '',
      code: row.code ?? null,
      name: row.name,
      slug: row.slug,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function locationCity(row) {
    return {
      id: row.id,
      countryId: row.country_id,
      countryName: row.country_name ?? '',
      stateId: row.state_id,
      stateName: row.state_name ?? '',
      name: row.name,
      slug: row.slug,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function locationLocality(row) {
    return {
      id: row.id,
      countryId: row.country_id,
      countryName: row.country_name ?? '',
      stateId: row.state_id,
      stateName: row.state_name ?? '',
      cityId: row.city_id,
      cityName: row.city_name ?? '',
      name: row.name,
      slug: row.slug,
      postalCode: row.postal_code ?? null,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function frontendModalCities() {
    const rows = db.all(
      `SELECT f.*, ci.name AS city_name, ci.country_id AS city_country_id, s.name AS state_name,
              c.code AS country_code, c.name AS country_name
       FROM frontend_modal_cities f
       JOIN location_cities ci ON ci.id = f.city_id
       JOIN location_states s ON s.id = ci.state_id
       JOIN location_countries c ON c.id = f.country_id
       ORDER BY c.name ASC, f.sort_order ASC, ci.name ASC`,
    );
    return {
      items: rows.map((row) => ({
        cityId: row.city_id,
        cityName: row.city_name,
        countryId: row.country_id,
        countryCode: String(row.country_code || '').toLowerCase(),
        countryName: row.country_name,
        sortOrder: row.sort_order,
        iconMediaId: row.icon_media_id ?? null,
        iconUrl: mediaStorageUrl(row.icon_media_id),
      })),
    };
  }

  // ── venue filters ─────────────────────────────────────────────────────────
  function venueFilterOption(row) {
    return {
      id: row.id,
      group: row.group_name,
      key: row.key,
      label: row.label,
      value: row.value,
      icon: row.icon ?? null,
      parentLabel: row.parent_label ?? null,
      sortOrder: row.sort_order,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function filterControl(row) {
    return {
      key: row.key,
      label: row.label,
      kind: row.kind,
      sourceGroup: row.source_group ?? null,
      sourceValue: row.source_value ?? null,
      sortOrder: row.sort_order,
      isVisible: Boolean(row.is_visible),
      isActive: Boolean(row.is_active),
    };
  }

  // ── settings ──────────────────────────────────────────────────────────────
  function settingEntry(entry, value) {
    return {
      key: entry.key,
      label: entry.label,
      description: entry.description,
      group: entry.group,
      type: entry.type,
      public: entry.public,
      value: value === undefined ? entry.default : value,
    };
  }

  // ── venues ────────────────────────────────────────────────────────────────
  function venueGallery(venueRow) {
    const images = db.all(
      `SELECT id, storage_key FROM venue_media
       WHERE venue_id = ? AND kind = 'IMAGE' AND state = 'READY'
       ORDER BY COALESCE(sort_order, 0) ASC, created_at ASC`,
      venueRow.id,
    );
    const urls = images.map((image) => urlFor(image.storage_key)).filter(Boolean);
    let cover = null;
    if (venueRow.cover_media_id) {
      const coverMedia = images.find((image) => image.id === venueRow.cover_media_id);
      if (coverMedia) cover = urlFor(coverMedia.storage_key);
    }
    if (!cover && venueRow.cover_image_url) cover = venueRow.cover_image_url;
    if (!cover && urls.length > 0) cover = urls[0];

    let gallery = urls;
    if (gallery.length === 0) {
      const stored = parseJson(venueRow.gallery_image_urls, []);
      gallery = Array.isArray(stored) ? stored.filter((item) => typeof item === 'string' && item) : [];
    }
    return { coverImageUrl: cover ?? null, galleryImageUrls: gallery };
  }

  function venueSummaryCore(row) {
    const gallery = venueGallery(row);
    return {
      id: row.id,
      countryCode: String(row.country_code || 'in').toLowerCase(),
      slug: row.slug,
      name: row.name,
      city: row.city_name ?? '',
      locality: row.locality_name ?? null,
      venueType: row.venue_type ?? null,
      rating: row.rating === null || row.rating === undefined ? null : Number(row.rating),
      reviewLabel: row.review_label ?? null,
      rooms: row.rooms ?? null,
      parking: row.parking ?? null,
      foodPreference: row.food_preference ?? null,
      venueAreas: parseJson(row.venue_areas, []),
      facilities: parseJson(row.facilities, []),
      tags: parseJson(row.tags, []),
      badges: parseJson(row.badges, []),
      isPartner: Boolean(row.is_partner),
      summary: row.summary ?? null,
      capacityMin: Number(row.capacity_min),
      capacityMax: Number(row.capacity_max),
      eventTypes: parseJson(row.event_types, []),
      coverImageUrl: gallery.coverImageUrl,
      galleryImageUrls: gallery.galleryImageUrls,
      pricingCtaLabel: row.pricing_cta_label || 'Get best price',
      quoteRequired: true,
    };
  }

  function adminVenueSummary(row) {
    return {
      ...venueSummaryCore(row),
      countryName: row.country_name ?? '',
      stateName: row.state_name ?? '',
      priceDisplay: row.price_display ?? '',
      status: row.status,
      showOnHome: Boolean(row.show_on_home),
      homeSortOrder: row.home_sort_order ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function venueMediaRowsFor(venueId) {
    return db.all(
      `SELECT * FROM venue_media WHERE venue_id = ? ORDER BY COALESCE(sort_order, 0) ASC, created_at ASC`,
      venueId,
    );
  }

  function adminMediaItem(row, thumbUrl = null) {
    const ready = row.state === 'READY';
    const url = ready ? urlFor(row.storage_key) : null;
    const thumbnailUrl = row.kind === 'VIDEO' ? (ready ? thumbUrl : null) : url;
    const variants =
      ready && row.kind === 'IMAGE'
        ? { thumbnail: url, card: url, gallery: url, full: url }
        : ready && row.kind === 'VIDEO'
          ? { thumbnail: thumbUrl ?? url, card: url, gallery: thumbUrl ?? url, full: url }
          : null;
    return {
      id: row.id,
      kind: row.kind,
      state: row.state,
      fileName: row.file_name ?? null,
      url,
      thumbnailUrl,
      width: row.width ?? null,
      height: row.height ?? null,
      sortOrder: row.sort_order ?? null,
      createdAt: row.created_at,
      variants,
    };
  }

  function adminMediaItemWithThumb(row, byId) {
    let thumbUrl = null;
    if (row.thumbnail_media_id && byId) {
      const thumb = byId.get(row.thumbnail_media_id);
      if (thumb && thumb.state === 'READY') thumbUrl = urlFor(thumb.storage_key);
    }
    return adminMediaItem(row, thumbUrl);
  }

  function venueMediaList(venueRow) {
    const rows = venueMediaRowsFor(venueRow.id);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return {
      items: rows.map((row) => adminMediaItemWithThumb(row, byId)),
      coverMediaId: venueRow.cover_media_id ?? null,
      uploadsEnabled: true,
    };
  }

  function venueSpaces(venueId) {
    return db
      .all('SELECT * FROM venue_spaces WHERE venue_id = ? ORDER BY sort_order ASC, name ASC', venueId)
      .map((row) => ({
        id: row.id,
        name: row.name,
        kind: row.kind,
        capacitySeating: row.capacity_seating ?? null,
        capacityFloating: row.capacity_floating ?? null,
        minCapacity: row.min_capacity ?? null,
        description: row.description ?? null,
        sortOrder: row.sort_order,
        isActive: Boolean(row.is_active),
      }));
  }

  function venueMediaItems(venueId) {
    const rows = venueMediaRowsFor(venueId).filter((row) => row.state === 'READY');
    const byId = new Map(rows.map((row) => [row.id, row]));
    return rows.map((row) => {
      const item = adminMediaItemWithThumb(row, byId);
      return {
        id: item.id,
        url: item.url,
        thumbnailUrl: item.thumbnailUrl ?? item.url,
        galleryUrl: row.kind === 'VIDEO' ? item.thumbnailUrl ?? item.url : item.url,
        kind: row.kind,
        width: item.width,
        height: item.height,
      };
    });
  }

  function venueDetailCore(row) {
    return {
      ...venueSummaryCore(row),
      description: row.description,
      amenities: parseJson(row.amenities, []),
      policies: row.policies ?? null,
      addressLine: row.address_line,
      latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
      longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
      media: venueMediaItems(row.id),
    };
  }

  function adminVenueDetail(row) {
    return {
      ...venueDetailCore(row),
      locationCountryId: row.location_country_id,
      locationStateId: row.location_state_id,
      locationCityId: row.location_city_id,
      locationLocalityId: row.location_locality_id ?? null,
      postalCode: row.postal_code ?? null,
      countryName: row.country_name ?? '',
      stateName: row.state_name ?? '',
      priceDisplay: row.price_display ?? '',
      status: row.status,
      showOnHome: Boolean(row.show_on_home),
      homeSortOrder: row.home_sort_order ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      spaces: venueSpaces(row.id),
    };
  }

  // ── enquiries ─────────────────────────────────────────────────────────────
  function enquiryAttachments(enquiryId) {
    return db
      .all('SELECT * FROM enquiry_attachments WHERE enquiry_id = ? ORDER BY created_at ASC', enquiryId)
      .map((row) => ({
        id: row.id,
        kind: row.kind,
        fileName: row.file_name ?? null,
        contentType: row.content_type,
        sizeBytes: Number(row.size_bytes),
        url: `${baseUrl}/api/v1/admin/enquiries/${encodeURIComponent(enquiryId)}/attachments/${encodeURIComponent(row.id)}/download`,
        createdAt: row.created_at,
      }));
  }

  function enquiry(row) {
    const out = {
      id: row.id,
      source: row.source,
      name: row.name,
      mobile: row.mobile,
    };
    if (row.email !== null && row.email !== undefined) out.email = row.email;
    if (row.marketing_consent !== null && row.marketing_consent !== undefined) {
      out.marketingConsent = Boolean(row.marketing_consent);
    }
    if (row.city) out.city = row.city;
    if (row.venue_id) out.venueId = row.venue_id;
    if (row.venue_name) out.venueName = row.venue_name;
    if (row.event_type) out.eventType = row.event_type;
    if (row.event_date) out.eventDate = row.event_date;
    if (row.event_date_end) out.eventDateEnd = row.event_date_end;
    if (row.preferred_time_window) out.preferredTimeWindow = row.preferred_time_window;
    if (row.locality_preference) out.localityPreference = row.locality_preference;
    if (row.venue_type_preference) out.venueTypePreference = row.venue_type_preference;
    if (row.rooms_required !== null && row.rooms_required !== undefined) {
      out.roomsRequired = Number(row.rooms_required);
    }
    if (row.food_preference) out.foodPreference = row.food_preference;
    if (row.budget_range_label) out.budgetRangeLabel = row.budget_range_label;
    if (row.guest_count !== null && row.guest_count !== undefined) {
      out.guestCount = Number(row.guest_count);
    }
    if (row.message) out.message = row.message;
    if (row.page_path) out.pagePath = row.page_path;
    out.context = parseJson(row.context, {});
    out.status = row.status;
    out.isCampaignLead = Boolean(row.is_campaign_lead);
    if (row.campaign_link_id) out.campaignLinkId = row.campaign_link_id;
    if (row.campaign_source) out.campaignSource = row.campaign_source;
    if (row.campaign_medium) out.campaignMedium = row.campaign_medium;
    if (row.campaign_name) out.campaignName = row.campaign_name;
    if (row.campaign_city) out.campaignCity = row.campaign_city;
    out.attachments = enquiryAttachments(row.id);
    if (row.admin_notes !== null && row.admin_notes !== undefined) out.adminNotes = row.admin_notes;
    if (row.last_action_by) out.lastActionBy = row.last_action_by;
    out.createdAt = row.created_at;
    out.updatedAt = row.updated_at;
    return out;
  }

  function enquirySuggestion(row) {
    return {
      id: row.id,
      enquiryId: row.enquiry_id,
      venueId: row.venue_id,
      venueName: row.venue_name ?? '',
      venueSlug: row.venue_slug ?? '',
      city: row.city_name ?? '',
      locality: row.locality_name ?? null,
      venueType: row.venue_type ?? null,
      capacityMin: Number(row.capacity_min ?? 0),
      capacityMax: Number(row.capacity_max ?? 0),
      score: Number(row.score ?? 0),
      reasons: parseJson(row.reasons, []),
      sortOrder: Number(row.sort_order ?? 0),
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  // ── subscribers ───────────────────────────────────────────────────────────
  function subscriber(row) {
    return {
      id: row.id,
      email: row.email,
      name: row.name ?? null,
      city: row.city ?? null,
      phone: row.phone ?? null,
      source: row.source ?? null,
      status: row.status,
      consentAt: row.consent_at ?? null,
      subscribedAt: row.subscribed_at,
      unsubscribedAt: row.unsubscribed_at ?? null,
      unsubscribeReason: row.unsubscribe_reason ?? null,
      unsubscribeFeedback: row.unsubscribe_feedback ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  // ── settings entities ─────────────────────────────────────────────────────
  function office(row) {
    return {
      id: row.id,
      countryCode: row.country_code ? String(row.country_code).toLowerCase() : null,
      title: row.title,
      officeTypeLabel: row.office_type_label ?? null,
      description: row.description ?? null,
      addressLine1: row.address_line1,
      addressLine2: row.address_line2 ?? null,
      city: row.city,
      state: row.state ?? null,
      postalCode: row.postal_code ?? null,
      country: row.country,
      phone: row.phone ?? null,
      mapUrl: row.map_url ?? null,
      sortOrder: row.sort_order,
      isFeatured: Boolean(row.is_featured),
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function popularCity(row) {
    return {
      id: row.id,
      cityId: row.city_id,
      cityName: row.city_name,
      countryCode: String(row.country_code || 'in').toLowerCase(),
      sortOrder: row.sort_order,
    };
  }

  function campaignLink(row) {
    return {
      id: row.id,
      popup: row.popup,
      utmSource: row.utm_source,
      utmMedium: row.utm_medium,
      utmCampaign: row.utm_campaign,
      cityId: row.city_id ?? null,
      cityName: row.city_name ?? null,
      url: row.url,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  // ── reels ─────────────────────────────────────────────────────────────────
  function reel(row) {
    return {
      id: row.id,
      videoId: row.video_id,
      title: row.title,
      videoUrl: row.video_url || `https://www.youtube.com/shorts/${row.video_id}`,
      thumbnailUrl: row.thumbnail_url || `https://i.ytimg.com/vi/${row.video_id}/hq2.jpg`,
      venueName: row.venue_name ?? null,
      location: row.location ?? null,
      sortOrder: row.sort_order,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  // ── messaging ─────────────────────────────────────────────────────────────
  function messageTemplate(row) {
    return {
      id: row.id,
      key: row.key,
      channel: row.channel,
      category: row.category,
      name: row.name,
      description: row.description ?? null,
      subject: row.subject ?? null,
      body: row.body,
      variables: parseJson(row.variables, []),
      isActive: Boolean(row.is_active),
      dltTemplateId: row.dlt_template_id ?? null,
      msg91FlowId: row.msg91_flow_id ?? null,
      sortOrder: row.sort_order,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function messageLog(row) {
    return {
      id: row.id,
      templateKey: row.template_key,
      channel: row.channel,
      recipient: row.recipient,
      providerMessageId: row.provider_message_id ?? null,
      status: row.status,
      errorMessage: row.error_message ?? null,
      metadata: parseJson(row.metadata, {}),
      sentAt: row.sent_at ?? null,
      deliveredAt: row.delivered_at ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  return {
    urlFor,
    mediaStorageUrl,
    locationCountry,
    locationState,
    locationCity,
    locationLocality,
    frontendModalCities,
    venueFilterOption,
    filterControl,
    settingEntry,
    venueSummaryCore,
    adminVenueSummary,
    venueMediaRowsFor,
    adminMediaItem,
    adminMediaItemWithThumb,
    venueMediaList,
    venueSpaces,
    venueMediaItems,
    venueDetailCore,
    adminVenueDetail,
    enquiryAttachments,
    enquiry,
    enquirySuggestion,
    subscriber,
    office,
    popularCity,
    campaignLink,
    reel,
    messageTemplate,
    messageLog,
  };
}
