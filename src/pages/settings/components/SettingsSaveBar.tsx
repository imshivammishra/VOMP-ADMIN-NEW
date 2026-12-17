// Developed by Builtify.

import { AdminIcon, AdminStatusBadge } from '@/components/admin';

export function SettingsSaveBar({
  dirty,
  saving,
  saveLabel = 'Save changes',
  onDiscard,
  onSave,
}: {
  dirty: boolean;
  saving: boolean;
  saveLabel?: string;
  onDiscard: () => void;
  onSave: () => void;
}): JSX.Element {
  return (
    <div className="sticky bottom-4 z-20 mt-8 rounded-[12px] border border-slate-200 bg-white/95 p-4 shadow-[0_28px_60px_-32px_rgba(15,23,42,0.35)] backdrop-blur">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <AdminStatusBadge label={dirty ? 'Unsaved changes' : 'No changes'} tone={dirty ? 'warning' : 'success'} />
          <p className="text-sm text-slate-500">
            {dirty
              ? 'Review the current section and save only these changes.'
              : 'This section is in sync with the latest saved configuration.'}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button type="button" className="admin-btn-secondary" disabled={!dirty || saving} onClick={onDiscard}>
            Discard
          </button>
          <button
            type="button"
            className="admin-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!dirty || saving}
            onClick={onSave}
          >
            <AdminIcon name="checkCircle" className="h-4 w-4" />
            {saving ? 'Saving…' : saveLabel}
          </button>
        </div>
      </div>
    </div>
  );
}