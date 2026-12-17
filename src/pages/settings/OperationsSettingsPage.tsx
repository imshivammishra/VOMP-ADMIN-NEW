// Developed by Builtify.

import { AdminPanel } from '@/components/admin';
import { LogoLoader } from '@/components/logo-loader';
import { SettingsSaveBar } from './components/SettingsSaveBar';
import { SETTINGS_SECTION_KEYS, settingToggleClass } from './settings-helpers';
import { useSettingsSectionForm } from './use-settings-section-form';

export function OperationsSettingsPage(): JSX.Element {
  const { settingsQuery, current, errors, dirty, saving, setCurrent, clearErrors, discard, save } =
    useSettingsSectionForm({
      keys: SETTINGS_SECTION_KEYS.operations,
      successTitle: 'Operational settings saved',
    });

  if (settingsQuery.isLoading) {
    return <LogoLoader label="Loading operational settings…" className="py-16" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="admin-section-title">Operations</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Live operational controls</h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-500">
          These controls affect the live public experience. Change them only during incidents, maintenance windows, or coordinated production actions.
        </p>
      </div>

      <AdminPanel title="Lead capture" eyebrow="Production impact">
        <div className="rounded-[10px] border border-amber-200 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-900">
          Turning off lead capture prevents new public enquiries from being accepted. Use this only when you need to stop intake temporarily.
        </div>

        <div className="mt-5 space-y-3">
          <label className={settingToggleClass(Boolean(errors['operational.leadCaptureEnabled']))}>
            <input
              type="checkbox"
              className="admin-checkbox"
              data-field-path="operational.leadCaptureEnabled"
              aria-invalid={errors['operational.leadCaptureEnabled'] ? 'true' : 'false'}
              checked={current.leadCaptureEnabled}
              onChange={(event) => {
                clearErrors('operational.leadCaptureEnabled');
                setCurrent((state) => ({ ...state, leadCaptureEnabled: event.target.checked }));
              }}
            />
            Accept new enquiries from the public site
          </label>
          {errors['operational.leadCaptureEnabled'] ? (
            <p className="text-sm font-medium text-rose-600">{errors['operational.leadCaptureEnabled']}</p>
          ) : null}
        </div>
      </AdminPanel>

      <AdminPanel title="Enquiry emails" eyebrow="Communications">
        <div className="rounded-[10px] border border-slate-200 bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-600">
          Use this when you need enquiries to continue saving in admin, but you want to temporarily stop transactional acknowledgement emails to users and alert emails to the team.
        </div>

        <div className="mt-5 space-y-3">
          <label className={settingToggleClass(Boolean(errors['operational.enquiryEmailsEnabled']))}>
            <input
              type="checkbox"
              className="admin-checkbox"
              data-field-path="operational.enquiryEmailsEnabled"
              aria-invalid={errors['operational.enquiryEmailsEnabled'] ? 'true' : 'false'}
              checked={current.enquiryEmailsEnabled}
              onChange={(event) => {
                clearErrors('operational.enquiryEmailsEnabled');
                setCurrent((state) => ({ ...state, enquiryEmailsEnabled: event.target.checked }));
              }}
            />
            Send user and admin emails when a new enquiry is received
          </label>
          {errors['operational.enquiryEmailsEnabled'] ? (
            <p className="text-sm font-medium text-rose-600">{errors['operational.enquiryEmailsEnabled']}</p>
          ) : null}
        </div>
      </AdminPanel>

      <SettingsSaveBar dirty={dirty} saving={saving} onDiscard={discard} onSave={save} />
    </div>
  );
}
