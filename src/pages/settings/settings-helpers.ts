// Developed by Builtify.

import type { AdminSettingKey, AdminSettingsUpdateItem } from '@vomp/types';

export const SETTINGS_FIELD_ORDER: AdminSettingKey[] = [
  'home.ownerSectionVisible',
  'reels.sectionVisible',
  'reels.sectionTitle',
  'reels.sectionSubtitle',
  'website.apiBaseUrl',
  'enquiry.teamWhatsApp',
  'support.phone',
  'support.email',
  'support.address',
  'support.whatsappMessage',
  'campaign.instagramUrl',
  'campaign.facebookUrl',
  'campaign.googleAdsUrl',
  'campaign.youtubeUrl',
  'campaign.linkedinUrl',
  'tracking.metaPixel.enabled',
  'tracking.metaPixel.pixelId',
  'tracking.gtm.enabled',
  'tracking.ga4.enabled',
  'tracking.gtm.containerId',
  'tracking.ga4.measurementId',
  'tracking.events.pageView',
  'tracking.events.lead',
  'tracking.events.subscribe',
  'tracking.events.venueView',
  'tracking.events.search',
  'seo.googleSiteVerification',
  'operational.leadCaptureEnabled',
  'operational.enquiryEmailsEnabled',
];

export type SettingsFormState = {
  homeOwnerSectionVisible: boolean;
  reelsSectionVisible: boolean;
  reelsSectionTitle: string;
  reelsSectionSubtitle: string;
  apiBaseUrl: string;
  enquiryTeamWhatsApp: string;
  supportPhone: string;
  supportEmail: string;
  supportAddress: string;
  supportWhatsAppMessage: string;
  campaignInstagramUrl: string;
  campaignFacebookUrl: string;
  campaignGoogleAdsUrl: string;
  campaignYoutubeUrl: string;
  campaignLinkedinUrl: string;
  gtmEnabled: boolean;
  gtmContainerId: string;
  ga4Enabled: boolean;
  ga4MeasurementId: string;
  metaPixelEnabled: boolean;
  metaPixelId: string;
  trackPageView: boolean;
  trackLead: boolean;
  trackSubscribe: boolean;
  trackVenueView: boolean;
  trackSearch: boolean;
  googleSiteVerification: string;
  leadCaptureEnabled: boolean;
  enquiryEmailsEnabled: boolean;
};

export const EMPTY_SETTINGS_STATE: SettingsFormState = {
  homeOwnerSectionVisible: true,
  reelsSectionVisible: true,
  reelsSectionTitle: '',
  reelsSectionSubtitle: '',
  apiBaseUrl: '',
  enquiryTeamWhatsApp: '',
  supportPhone: '',
  supportEmail: '',
  supportAddress: '',
  supportWhatsAppMessage: '',
  campaignInstagramUrl: '',
  campaignFacebookUrl: '',
  campaignGoogleAdsUrl: '',
  campaignYoutubeUrl: '',
  campaignLinkedinUrl: '',
  gtmEnabled: true,
  gtmContainerId: '',
  ga4Enabled: true,
  ga4MeasurementId: '',
  metaPixelEnabled: true,
  metaPixelId: '',
  trackPageView: true,
  trackLead: true,
  trackSubscribe: true,
  trackVenueView: true,
  trackSearch: true,
  googleSiteVerification: '',
  leadCaptureEnabled: true,
  enquiryEmailsEnabled: true,
};

export const SETTINGS_SECTION_KEYS = {
  website: ['home.ownerSectionVisible'],
  reels: ['reels.sectionVisible', 'reels.sectionTitle', 'reels.sectionSubtitle'],
  apiSource: ['website.apiBaseUrl'],
  contact: [
    'enquiry.teamWhatsApp',
    'support.phone',
    'support.email',
    'support.address',
    'support.whatsappMessage',
  ],
  campaignUrls: [
    'campaign.instagramUrl',
    'campaign.facebookUrl',
    'campaign.googleAdsUrl',
    'campaign.youtubeUrl',
    'campaign.linkedinUrl',
  ],
  tracking: [
    'tracking.metaPixel.enabled',
    'tracking.metaPixel.pixelId',
    'tracking.gtm.enabled',
    'tracking.ga4.enabled',
    'tracking.gtm.containerId',
    'tracking.ga4.measurementId',
    'tracking.events.pageView',
    'tracking.events.lead',
    'tracking.events.subscribe',
    'tracking.events.venueView',
    'tracking.events.search',
    'seo.googleSiteVerification',
  ],
  operations: ['operational.leadCaptureEnabled', 'operational.enquiryEmailsEnabled'],
} as const satisfies Record<string, AdminSettingKey[]>;

export type SettingsSectionKey = keyof typeof SETTINGS_SECTION_KEYS;

export function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function hydrateSettings(values: Record<string, unknown>): SettingsFormState {
  return {
    homeOwnerSectionVisible: Boolean(values['home.ownerSectionVisible']),
    reelsSectionVisible: values['reels.sectionVisible'] !== false,
    reelsSectionTitle: asString(values['reels.sectionTitle']),
    reelsSectionSubtitle: asString(values['reels.sectionSubtitle']),
    apiBaseUrl: asString(values['website.apiBaseUrl']),
    enquiryTeamWhatsApp: asString(values['enquiry.teamWhatsApp']),
    supportPhone: asString(values['support.phone']),
    supportEmail: asString(values['support.email']),
    supportAddress: asString(values['support.address']),
    supportWhatsAppMessage: asString(values['support.whatsappMessage']),
    campaignInstagramUrl: asString(values['campaign.instagramUrl']),
    campaignFacebookUrl: asString(values['campaign.facebookUrl']),
    campaignGoogleAdsUrl: asString(values['campaign.googleAdsUrl']),
    campaignYoutubeUrl: asString(values['campaign.youtubeUrl']),
    campaignLinkedinUrl: asString(values['campaign.linkedinUrl']),
    gtmEnabled: Boolean(values['tracking.gtm.enabled']),
    gtmContainerId: asString(values['tracking.gtm.containerId']),
    ga4Enabled: Boolean(values['tracking.ga4.enabled']),
    ga4MeasurementId: asString(values['tracking.ga4.measurementId']),
    metaPixelEnabled: Boolean(values['tracking.metaPixel.enabled']),
    metaPixelId: asString(values['tracking.metaPixel.pixelId']),
    trackPageView: Boolean(values['tracking.events.pageView']),
    trackLead: Boolean(values['tracking.events.lead']),
    trackSubscribe: Boolean(values['tracking.events.subscribe']),
    trackVenueView: Boolean(values['tracking.events.venueView']),
    trackSearch: Boolean(values['tracking.events.search']),
    googleSiteVerification: asString(values['seo.googleSiteVerification']),
    leadCaptureEnabled: Boolean(values['operational.leadCaptureEnabled']),
    enquiryEmailsEnabled: Boolean(values['operational.enquiryEmailsEnabled']),
  };
}

export function buildSettingsUpdateItems(
  state: SettingsFormState,
  keys: readonly AdminSettingKey[] = SETTINGS_FIELD_ORDER,
): AdminSettingsUpdateItem[] {
  const allItems: Partial<Record<AdminSettingKey, AdminSettingsUpdateItem>> = {
    'home.ownerSectionVisible': {
      key: 'home.ownerSectionVisible',
      value: state.homeOwnerSectionVisible,
    },
    'reels.sectionVisible': {
      key: 'reels.sectionVisible',
      value: state.reelsSectionVisible,
    },
    'reels.sectionTitle': {
      key: 'reels.sectionTitle',
      value: state.reelsSectionTitle.trim() || null,
    },
    'reels.sectionSubtitle': {
      key: 'reels.sectionSubtitle',
      value: state.reelsSectionSubtitle.trim() || null,
    },
    'website.apiBaseUrl': {
      key: 'website.apiBaseUrl',
      value: state.apiBaseUrl.trim() || null,
    },
    'enquiry.teamWhatsApp': {
      key: 'enquiry.teamWhatsApp',
      value: state.enquiryTeamWhatsApp.trim() || null,
    },
    'support.phone': {
      key: 'support.phone',
      value: state.supportPhone.trim() || null,
    },
    'support.email': {
      key: 'support.email',
      value: state.supportEmail.trim() || null,
    },
    'support.address': {
      key: 'support.address',
      value: state.supportAddress.trim() || null,
    },
    'support.whatsappMessage': {
      key: 'support.whatsappMessage',
      value: state.supportWhatsAppMessage.trim() || null,
    },
    'campaign.instagramUrl': {
      key: 'campaign.instagramUrl',
      value: state.campaignInstagramUrl.trim() || null,
    },
    'campaign.facebookUrl': {
      key: 'campaign.facebookUrl',
      value: state.campaignFacebookUrl.trim() || null,
    },
    'campaign.googleAdsUrl': {
      key: 'campaign.googleAdsUrl',
      value: state.campaignGoogleAdsUrl.trim() || null,
    },
    'campaign.youtubeUrl': {
      key: 'campaign.youtubeUrl',
      value: state.campaignYoutubeUrl.trim() || null,
    },
    'campaign.linkedinUrl': {
      key: 'campaign.linkedinUrl',
      value: state.campaignLinkedinUrl.trim() || null,
    },
    'tracking.metaPixel.enabled': {
      key: 'tracking.metaPixel.enabled',
      value: state.metaPixelEnabled,
    },
    'tracking.metaPixel.pixelId': {
      key: 'tracking.metaPixel.pixelId',
      value: state.metaPixelId.trim() || null,
    },
    'tracking.gtm.enabled': {
      key: 'tracking.gtm.enabled',
      value: state.gtmEnabled,
    },
    'tracking.ga4.enabled': {
      key: 'tracking.ga4.enabled',
      value: state.ga4Enabled,
    },
    'tracking.gtm.containerId': {
      key: 'tracking.gtm.containerId',
      value: state.gtmContainerId.trim() || null,
    },
    'tracking.ga4.measurementId': {
      key: 'tracking.ga4.measurementId',
      value: state.ga4MeasurementId.trim() || null,
    },
    'tracking.events.pageView': {
      key: 'tracking.events.pageView',
      value: state.trackPageView,
    },
    'tracking.events.lead': {
      key: 'tracking.events.lead',
      value: state.trackLead,
    },
    'tracking.events.subscribe': {
      key: 'tracking.events.subscribe',
      value: state.trackSubscribe,
    },
    'tracking.events.venueView': {
      key: 'tracking.events.venueView',
      value: state.trackVenueView,
    },
    'tracking.events.search': {
      key: 'tracking.events.search',
      value: state.trackSearch,
    },
    'seo.googleSiteVerification': {
      key: 'seo.googleSiteVerification',
      value: state.googleSiteVerification.trim() || null,
    },
    'operational.leadCaptureEnabled': {
      key: 'operational.leadCaptureEnabled',
      value: state.leadCaptureEnabled,
    },
    'operational.enquiryEmailsEnabled': {
      key: 'operational.enquiryEmailsEnabled',
      value: state.enquiryEmailsEnabled,
    },
  };

  return keys.map((key) => {
    const item = allItems[key];
    if (!item) {
      throw new Error(`Unsupported settings key in section payload: ${key}`);
    }
    return item;
  });
}

export function pickSettingsSectionState(
  state: SettingsFormState,
  keys: readonly AdminSettingKey[],
): Record<AdminSettingKey, unknown> {
  const items = buildSettingsUpdateItems(state, keys);
  return Object.fromEntries(items.map((item) => [item.key, item.value])) as Record<
    AdminSettingKey,
    unknown
  >;
}

export function isSettingsSectionDirty(
  saved: SettingsFormState,
  current: SettingsFormState,
  keys: readonly AdminSettingKey[],
): boolean {
  return JSON.stringify(pickSettingsSectionState(saved, keys)) !== JSON.stringify(pickSettingsSectionState(current, keys));
}

export function settingControlClass(baseClassName: string, invalid: boolean): string {
  return invalid
    ? `${baseClassName} border-rose-300 bg-rose-50 text-rose-950 placeholder:text-rose-400 focus:border-rose-500 focus:ring-rose-200`
    : baseClassName;
}

export function settingToggleClass(invalid: boolean): string {
  return invalid
    ? 'flex items-center gap-3 rounded-[10px] border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800'
    : 'flex items-center gap-3 rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700';
}
