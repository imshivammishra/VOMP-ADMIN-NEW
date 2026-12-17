// Developed by Builtify.

import { describe, expect, it } from 'vitest';

import {
  buildSettingsUpdateItems,
  EMPTY_SETTINGS_STATE,
  hydrateSettings,
  isSettingsSectionDirty,
  SETTINGS_SECTION_KEYS,
} from './settings-helpers';

describe('settings helpers', () => {
  it('hydrates the admin settings form state from raw values', () => {
    expect(
      hydrateSettings({
        'home.ownerSectionVisible': false,
        'website.apiBaseUrl': 'https://dev.api.venueonmyplate.com',
        'support.phone': '+91 94624 60555',
        'tracking.gtm.enabled': false,
        'operational.leadCaptureEnabled': true,
        'operational.enquiryEmailsEnabled': false,
        'reels.sectionVisible': false,
        'reels.sectionTitle': 'Stories',
        'campaign.instagramUrl': 'https://example.com/register',
      }),
    ).toMatchObject({
      homeOwnerSectionVisible: false,
      apiBaseUrl: 'https://dev.api.venueonmyplate.com',
      supportPhone: '+91 94624 60555',
      gtmEnabled: false,
      leadCaptureEnabled: true,
      enquiryEmailsEnabled: false,
      reelsSectionVisible: false,
      reelsSectionTitle: 'Stories',
      campaignInstagramUrl: 'https://example.com/register',
    });
  });

  it('builds the API source payload with empty values cleared to null', () => {
    expect(
      buildSettingsUpdateItems(
        { ...EMPTY_SETTINGS_STATE, apiBaseUrl: ' https://api.example.com ' },
        SETTINGS_SECTION_KEYS.apiSource,
      ),
    ).toEqual([{ key: 'website.apiBaseUrl', value: 'https://api.example.com' }]);

    expect(
      buildSettingsUpdateItems(
        { ...EMPTY_SETTINGS_STATE, apiBaseUrl: '   ' },
        SETTINGS_SECTION_KEYS.apiSource,
      ),
    ).toEqual([{ key: 'website.apiBaseUrl', value: null }]);
  });

  it('builds update payloads for only the requested settings section', () => {
    const items = buildSettingsUpdateItems(
      {
        ...EMPTY_SETTINGS_STATE,
        supportPhone: ' +91 1234567890 ',
        supportEmail: ' ops@example.com ',
        enquiryTeamWhatsApp: ' 919999999999 ',
      },
      SETTINGS_SECTION_KEYS.contact,
    );

    expect(items.map((item) => item.key)).toEqual(SETTINGS_SECTION_KEYS.contact);
    expect(items).toEqual([
      { key: 'enquiry.teamWhatsApp', value: '919999999999' },
      { key: 'support.phone', value: '+91 1234567890' },
      { key: 'support.email', value: 'ops@example.com' },
      { key: 'support.address', value: null },
      { key: 'support.whatsappMessage', value: null },
    ]);
  });

  it('builds reels and campaign URL settings payloads', () => {
    expect(
      buildSettingsUpdateItems(
        {
          ...EMPTY_SETTINGS_STATE,
          reelsSectionVisible: false,
          reelsSectionTitle: ' Real Stories ',
          reelsSectionSubtitle: ' Watch now ',
        },
        SETTINGS_SECTION_KEYS.reels,
      ),
    ).toEqual([
      { key: 'reels.sectionVisible', value: false },
      { key: 'reels.sectionTitle', value: 'Real Stories' },
      { key: 'reels.sectionSubtitle', value: 'Watch now' },
    ]);

    expect(
      buildSettingsUpdateItems(
        { ...EMPTY_SETTINGS_STATE, campaignInstagramUrl: ' https://instagram.com/vomp ' },
        SETTINGS_SECTION_KEYS.campaignUrls,
      ),
    ).toEqual([
      { key: 'campaign.instagramUrl', value: 'https://instagram.com/vomp' },
      { key: 'campaign.facebookUrl', value: null },
      { key: 'campaign.googleAdsUrl', value: null },
      { key: 'campaign.youtubeUrl', value: null },
      { key: 'campaign.linkedinUrl', value: null },
    ]);
  });

  it('detects dirty state only within the active settings section', () => {
    const saved = {
      ...EMPTY_SETTINGS_STATE,
      supportPhone: '+91 94624 60555',
      leadCaptureEnabled: true,
      enquiryEmailsEnabled: true,
    };
    const current = {
      ...saved,
      enquiryEmailsEnabled: false,
    };

    expect(isSettingsSectionDirty(saved, current, SETTINGS_SECTION_KEYS.contact)).toBe(false);
    expect(isSettingsSectionDirty(saved, current, SETTINGS_SECTION_KEYS.operations)).toBe(true);
  });
});
