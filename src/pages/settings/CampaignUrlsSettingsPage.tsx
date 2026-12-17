// Developed by Builtify.

import { AdminField, AdminFormSection } from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { SettingsSaveBar } from './components/SettingsSaveBar';
import {
  SETTINGS_SECTION_KEYS,
  settingControlClass,
  type SettingsFormState,
} from './settings-helpers';
import { useSettingsSectionForm } from './use-settings-section-form';

type CampaignUrlField = {
  key: keyof Pick<
    SettingsFormState,
    | 'campaignInstagramUrl'
    | 'campaignFacebookUrl'
    | 'campaignGoogleAdsUrl'
    | 'campaignYoutubeUrl'
    | 'campaignLinkedinUrl'
  >;
  settingKey: string;
  label: string;
  placeholder: string;
  hint: string;
};

const CAMPAIGN_URL_FIELDS: CampaignUrlField[] = [
  {
    key: 'campaignInstagramUrl',
    settingKey: 'campaign.instagramUrl',
    label: 'Instagram campaign URL',
    placeholder: 'https://venueonmyplate.in/?popup=lead&utm_source=instagram&utm_medium=paid_social',
    hint: 'Landing URL used by Instagram ads and bio links.',
  },
  {
    key: 'campaignFacebookUrl',
    settingKey: 'campaign.facebookUrl',
    label: 'Facebook campaign URL',
    placeholder: 'https://venueonmyplate.in/?popup=lead&utm_source=facebook&utm_medium=paid_social',
    hint: 'Landing URL used by Facebook ads.',
  },
  {
    key: 'campaignGoogleAdsUrl',
    settingKey: 'campaign.googleAdsUrl',
    label: 'Google Ads campaign URL',
    placeholder: 'https://venueonmyplate.in/?popup=lead&utm_source=google_ads&utm_medium=paid_search',
    hint: 'Landing URL used by Google Ads campaigns.',
  },
  {
    key: 'campaignYoutubeUrl',
    settingKey: 'campaign.youtubeUrl',
    label: 'YouTube campaign URL',
    placeholder: 'https://venueonmyplate.in/?popup=lead&utm_source=youtube&utm_medium=video_ads',
    hint: 'Landing URL used by YouTube ads.',
  },
  {
    key: 'campaignLinkedinUrl',
    settingKey: 'campaign.linkedinUrl',
    label: 'LinkedIn campaign URL',
    placeholder: 'https://venueonmyplate.in/?popup=lead&utm_source=linkedin&utm_medium=paid_social',
    hint: 'Landing URL used by LinkedIn campaigns.',
  },
];

export function CampaignUrlsSettingsPage(): JSX.Element {
  const { settingsQuery, current, errors, dirty, saving, setCurrent, clearErrors, discard, save } =
    useSettingsSectionForm({
      keys: SETTINGS_SECTION_KEYS.campaignUrls,
      successTitle: 'Campaign URLs saved',
    });

  if (settingsQuery.isLoading) {
    return <LogoLoader label="Loading campaign URLs…" className="py-16" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="admin-section-title">Campaign URLs</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Platform campaign landing links</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
          Store the public landing URL used for each advertising platform. Leave a field empty to
          clear that platform URL. Use full http(s) URLs.
        </p>
      </div>

      <AdminFormSection
        eyebrow="Public campaign links"
        title="Social & ads platforms"
        description="These URLs are exposed as public-safe website settings. Build individual ad links with UTM tracking on the Campaign Links page."
      >
        {CAMPAIGN_URL_FIELDS.map((field) => (
          <AdminField
            key={field.settingKey}
            label={field.label}
            hint={field.hint}
            error={errors[field.settingKey as keyof typeof errors]}
          >
            <input
              type="url"
              className={settingControlClass(
                'admin-input',
                Boolean(errors[field.settingKey as keyof typeof errors]),
              )}
              data-field-path={field.settingKey}
              aria-invalid={errors[field.settingKey as keyof typeof errors] ? 'true' : 'false'}
              value={current[field.key]}
              placeholder={field.placeholder}
              onChange={(event) => {
                clearErrors(field.settingKey as never);
                setCurrent((state) => ({ ...state, [field.key]: event.target.value }));
              }}
            />
          </AdminField>
        ))}
      </AdminFormSection>

      <SettingsSaveBar dirty={dirty} saving={saving} onDiscard={discard} onSave={save} />
    </div>
  );
}
