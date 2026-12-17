// Developed by Builtify.

import { AdminField, AdminFormSection } from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { SettingsSaveBar } from './components/SettingsSaveBar';
import {
  SETTINGS_SECTION_KEYS,
  settingControlClass,
  settingToggleClass,
} from './settings-helpers';
import { useSettingsSectionForm } from './use-settings-section-form';

export function ReelsSettingsPage(): JSX.Element {
  const { settingsQuery, current, errors, dirty, saving, setCurrent, clearErrors, discard, save } =
    useSettingsSectionForm({
      keys: SETTINGS_SECTION_KEYS.reels,
      successTitle: 'Reel settings saved',
    });

  if (settingsQuery.isLoading) {
    return <LogoLoader label="Loading reel settings…" className="py-16" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="admin-section-title">Reels</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Home page reels section</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
          Control whether the video stories section appears on the public home page and customise
          its heading and subtitle. Manage the individual reels from the Reels page.
        </p>
      </div>

      <AdminFormSection
        eyebrow="Public website"
        title="Section visibility"
        description="When hidden, the home page reels rail and its navigation links are removed from the public website. Reels stay saved in the library."
      >
        <div className="space-y-3">
          <label className={settingToggleClass(Boolean(errors['reels.sectionVisible']))}>
            <input
              type="checkbox"
              className="admin-checkbox"
              data-field-path="reels.sectionVisible"
              aria-invalid={errors['reels.sectionVisible'] ? 'true' : 'false'}
              checked={current.reelsSectionVisible}
              onChange={(event) => {
                clearErrors('reels.sectionVisible');
                setCurrent((state) => ({ ...state, reelsSectionVisible: event.target.checked }));
              }}
            />
            Show the reels section on the public home page
          </label>
          {errors['reels.sectionVisible'] ? (
            <p className="text-sm font-medium text-rose-600">{errors['reels.sectionVisible']}</p>
          ) : null}
        </div>
      </AdminFormSection>

      <AdminFormSection
        eyebrow="Section copy"
        title="Heading & subtitle"
        description="Leave a field empty to fall back to the default copy built into the website."
      >
        <AdminField
          label="Section heading"
          hint="Default: “A Glimpse of Venue On My Plate”"
          error={errors['reels.sectionTitle']}
        >
          <input
            className={settingControlClass('admin-input', Boolean(errors['reels.sectionTitle']))}
            data-field-path="reels.sectionTitle"
            aria-invalid={errors['reels.sectionTitle'] ? 'true' : 'false'}
            value={current.reelsSectionTitle}
            maxLength={120}
            placeholder="A Glimpse of Venue On My Plate"
            onChange={(event) => {
              clearErrors('reels.sectionTitle');
              setCurrent((state) => ({ ...state, reelsSectionTitle: event.target.value }));
            }}
          />
        </AdminField>
        <AdminField
          label="Section subtitle"
          hint="Shown below the heading. Maximum 320 characters."
          error={errors['reels.sectionSubtitle']}
        >
          <textarea
            className={settingControlClass('admin-textarea', Boolean(errors['reels.sectionSubtitle']))}
            data-field-path="reels.sectionSubtitle"
            aria-invalid={errors['reels.sectionSubtitle'] ? 'true' : 'false'}
            value={current.reelsSectionSubtitle}
            maxLength={320}
            rows={3}
            placeholder="Explore venue insights, destination celebrations and beautiful places through real videos from Venue On My Plate."
            onChange={(event) => {
              clearErrors('reels.sectionSubtitle');
              setCurrent((state) => ({ ...state, reelsSectionSubtitle: event.target.value }));
            }}
          />
        </AdminField>
      </AdminFormSection>

      <SettingsSaveBar dirty={dirty} saving={saving} onDiscard={discard} onSave={save} />
    </div>
  );
}
