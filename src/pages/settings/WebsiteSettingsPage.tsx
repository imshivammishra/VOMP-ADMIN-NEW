// Developed by Builtify.

import { AdminFormSection } from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { SettingsSaveBar } from './components/SettingsSaveBar';
import { SETTINGS_SECTION_KEYS, settingToggleClass } from './settings-helpers';
import { useSettingsSectionForm } from './use-settings-section-form';

export function WebsiteSettingsPage(): JSX.Element {
  const { settingsQuery, current, errors, dirty, saving, setCurrent, clearErrors, discard, save } =
    useSettingsSectionForm({
      keys: SETTINGS_SECTION_KEYS.website,
      successTitle: 'Website settings saved',
    });

  if (settingsQuery.isLoading) {
    return <LogoLoader label="Loading website settings…" className="py-16" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="admin-section-title">Website</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Public website visibility</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
          Keep this section focused on public visibility controls. Future website toggles can be added here without mixing them with support or tracking settings.
        </p>
      </div>

      <AdminFormSection
        eyebrow="Public website"
        title="Homepage owner section"
        description="Choose whether the owner-acquisition section is visible on the public home page. Section copy remains managed under Translations."
      >
        <div className="space-y-3">
          <label className={settingToggleClass(Boolean(errors['home.ownerSectionVisible']))}>
            <input
              type="checkbox"
              className="admin-checkbox"
              data-field-path="home.ownerSectionVisible"
              aria-invalid={errors['home.ownerSectionVisible'] ? 'true' : 'false'}
              checked={current.homeOwnerSectionVisible}
              onChange={(event) => {
                clearErrors('home.ownerSectionVisible');
                setCurrent((state) => ({ ...state, homeOwnerSectionVisible: event.target.checked }));
              }}
            />
            Show the “For venue owners” section on the public home page
          </label>
          {errors['home.ownerSectionVisible'] ? (
            <p className="text-sm font-medium text-rose-600">{errors['home.ownerSectionVisible']}</p>
          ) : null}
        </div>
      </AdminFormSection>

      <SettingsSaveBar dirty={dirty} saving={saving} onDiscard={discard} onSave={save} />
    </div>
  );
}