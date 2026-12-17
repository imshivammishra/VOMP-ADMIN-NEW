// Developed by Builtify.

import type { Dispatch, SetStateAction } from 'react';

import { AdminField, AdminFormSection } from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { SettingsSaveBar } from './components/SettingsSaveBar';
import {
  SETTINGS_SECTION_KEYS,
  settingControlClass,
  type SettingsFormState,
} from './settings-helpers';
import { useSettingsSectionForm } from './use-settings-section-form';

function updateContactField<K extends keyof SettingsFormState>(
  setCurrent: Dispatch<SetStateAction<SettingsFormState>>,
  key: K,
  value: SettingsFormState[K],
): void {
  setCurrent((state) => ({ ...state, [key]: value }));
}

export function ContactSettingsPage(): JSX.Element {
  const { settingsQuery, current, errors, dirty, saving, setCurrent, clearErrors, discard, save } =
    useSettingsSectionForm({
      keys: SETTINGS_SECTION_KEYS.contact,
      successTitle: 'Contact settings saved',
    });

  if (settingsQuery.isLoading) {
    return <LogoLoader label="Loading contact settings…" className="py-16" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="admin-section-title">Contact & WhatsApp</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Support channels and lead routing</h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-500">
          These values power the public support CTAs and the admin follow-up path. Keep them current and quote-oriented.
        </p>
      </div>

      <AdminFormSection
        eyebrow="Lead routing"
        title="Admin follow-up channels"
        description="Keep public support details and internal WhatsApp routing aligned so the team can respond quickly."
      >
        <AdminField
          label="Team WhatsApp target"
          error={errors['enquiry.teamWhatsApp']}
          hint="Use digits only, for example 919462460555."
        >
          <input
            className={settingControlClass('admin-input', Boolean(errors['enquiry.teamWhatsApp']))}
            data-field-path="enquiry.teamWhatsApp"
            aria-invalid={errors['enquiry.teamWhatsApp'] ? 'true' : 'false'}
            value={current.enquiryTeamWhatsApp}
            onChange={(event) => {
              clearErrors('enquiry.teamWhatsApp');
              updateContactField(setCurrent, 'enquiryTeamWhatsApp', event.target.value);
            }}
          />
        </AdminField>
        <AdminField label="Support phone" error={errors['support.phone']}>
          <input
            className={settingControlClass('admin-input', Boolean(errors['support.phone']))}
            data-field-path="support.phone"
            aria-invalid={errors['support.phone'] ? 'true' : 'false'}
            value={current.supportPhone}
            onChange={(event) => {
              clearErrors('support.phone');
              updateContactField(setCurrent, 'supportPhone', event.target.value);
            }}
          />
        </AdminField>
        <AdminField label="Support email" error={errors['support.email']}>
          <input
            className={settingControlClass('admin-input', Boolean(errors['support.email']))}
            data-field-path="support.email"
            aria-invalid={errors['support.email'] ? 'true' : 'false'}
            value={current.supportEmail}
            onChange={(event) => {
              clearErrors('support.email');
              updateContactField(setCurrent, 'supportEmail', event.target.value);
            }}
          />
        </AdminField>
        <AdminField
          label="Support address"
          error={errors['support.address']}
          hint="Use a generic public-facing address. Avoid city-specific copy unless that is the official address."
        >
          <textarea
            className={settingControlClass('admin-textarea min-h-[96px]', Boolean(errors['support.address']))}
            data-field-path="support.address"
            aria-invalid={errors['support.address'] ? 'true' : 'false'}
            value={current.supportAddress}
            onChange={(event) => {
              clearErrors('support.address');
              updateContactField(setCurrent, 'supportAddress', event.target.value);
            }}
          />
        </AdminField>
        <AdminField
          label="WhatsApp welcome message"
          error={errors['support.whatsappMessage']}
          hint="Used for the public WhatsApp CTA. Keep it friendly and quote-oriented."
        >
          <textarea
            className={settingControlClass(
              'admin-textarea min-h-[96px]',
              Boolean(errors['support.whatsappMessage']),
            )}
            data-field-path="support.whatsappMessage"
            aria-invalid={errors['support.whatsappMessage'] ? 'true' : 'false'}
            value={current.supportWhatsAppMessage}
            onChange={(event) => {
              clearErrors('support.whatsappMessage');
              updateContactField(setCurrent, 'supportWhatsAppMessage', event.target.value);
            }}
          />
        </AdminField>
      </AdminFormSection>

      <SettingsSaveBar dirty={dirty} saving={saving} onDiscard={discard} onSave={save} />
    </div>
  );
}