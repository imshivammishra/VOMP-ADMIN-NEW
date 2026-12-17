// Developed by Builtify.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@vomp/sdk';
import type { AdminSettingKey, AdminSettingsUpdateItem } from '@vomp/types';
import type { Dispatch, SetStateAction } from 'react';
import { useCallback, useMemo, useState } from 'react';
import { unstable_usePrompt as usePrompt, useBeforeUnload } from 'react-router-dom';

import { getProblemFieldErrors, toErrorMessage } from '@/lib/errors';
import { useToast } from '@/lib/toast';
import {
  buildSettingsUpdateItems,
  EMPTY_SETTINGS_STATE,
  hydrateSettings,
  isSettingsSectionDirty,
  SETTINGS_FIELD_ORDER,
  type SettingsFormState,
} from './settings-helpers';

function readSettingsValues(items: Array<{ key: string; value: unknown }>): SettingsFormState {
  return hydrateSettings(Object.fromEntries(items.map((item) => [item.key, item.value])));
}

export function useSettingsSectionForm({
  keys,
  successTitle,
}: {
  keys: readonly AdminSettingKey[];
  successTitle: string;
}): {
  settingsQuery: ReturnType<typeof useQuery>;
  current: SettingsFormState;
  errors: Partial<Record<AdminSettingKey, string>>;
  dirty: boolean;
  saving: boolean;
  saveError: unknown;
  setCurrent: Dispatch<SetStateAction<SettingsFormState>>;
  clearErrors: (...fieldKeys: AdminSettingKey[]) => void;
  discard: () => void;
  save: () => void;
} {
  const queryClient = useQueryClient();
  const [hydrated, setHydrated] = useState(false);
  const [saved, setSaved] = useState<SettingsFormState>(EMPTY_SETTINGS_STATE);
  const [current, setCurrent] = useState<SettingsFormState>(EMPTY_SETTINGS_STATE);
  const [errors, setErrors] = useState<Partial<Record<AdminSettingKey, string>>>({});
  const { toast } = useToast();

  const settingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => api.adminSettings(),
  });

  // Hydrate during render instead of in an effect. An effect commits one paint
  // with EMPTY_SETTINGS_STATE first, which flashes empty fields for a frame and
  // races any assertion made right after the fields appear.
  if (!hydrated && settingsQuery.data) {
    const next = readSettingsValues(settingsQuery.data.items);
    setSaved(next);
    setCurrent(next);
    setHydrated(true);
  }

  const clearErrors = useCallback((...fieldKeys: AdminSettingKey[]) => {
    if (fieldKeys.length === 0) return;
    setErrors((currentErrors) => {
      let changed = false;
      const next = { ...currentErrors };

      for (const fieldKey of fieldKeys) {
        if (!next[fieldKey]) continue;
        delete next[fieldKey];
        changed = true;
      }

      return changed ? next : currentErrors;
    });
  }, []);

  const focusSettingField = useCallback((fieldKey: AdminSettingKey): boolean => {
    const target = document.querySelector<HTMLElement>(`[data-field-path="${fieldKey}"]`);
    if (!target) return false;

    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      if ('focus' in target) {
        target.focus({ preventScroll: true });
      }
    }, 120);

    return true;
  }, []);

  const focusFirstSettingError = useCallback(
    (nextErrors: Partial<Record<AdminSettingKey, string>>): AdminSettingKey | null => {
      for (const fieldKey of SETTINGS_FIELD_ORDER) {
        if (!keys.includes(fieldKey) || !nextErrors[fieldKey]) continue;
        focusSettingField(fieldKey);
        return fieldKey;
      }
      return null;
    },
    [focusSettingField, keys],
  );

  const buildSettingErrorMap = useCallback(
    (error: unknown): Partial<Record<AdminSettingKey, string>> => {
      const parsed = getProblemFieldErrors(error);

      return keys.reduce<Partial<Record<AdminSettingKey, string>>>((acc, key) => {
        const message = parsed[key]?.[0];
        if (message) {
          acc[key] = message;
        }
        return acc;
      }, {});
    },
    [keys],
  );

  const mutation = useMutation({
    mutationFn: (items: AdminSettingsUpdateItem[]) => api.updateAdminSettings({ items }),
    onSuccess: async (response) => {
      const next = readSettingsValues(response.items);
      setSaved(next);
      setCurrent(next);
      setErrors({});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'settings'] }),
      ]);
      toast({ tone: 'success', title: successTitle });
    },
    onError: (error) => {
      const nextErrors = buildSettingErrorMap(error);
      const hasFieldErrors = Object.keys(nextErrors).length > 0;
      setErrors(nextErrors);

      const focusedField = hasFieldErrors ? focusFirstSettingError(nextErrors) : null;
      toast({
        tone: 'error',
        title: hasFieldErrors ? 'One or more fields are invalid.' : `Could not save these settings`,
        description: hasFieldErrors
          ? 'Review the highlighted settings and try again.'
          : toErrorMessage(error, 'Please retry.'),
      });

      if (hasFieldErrors && !focusedField) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
  });

  const dirty = useMemo(() => isSettingsSectionDirty(saved, current, keys), [current, keys, saved]);

  const discard = useCallback(() => {
    setCurrent(saved);
    setErrors({});
  }, [saved]);

  const save = useCallback(() => {
    mutation.mutate(buildSettingsUpdateItems(current, keys));
  }, [current, keys, mutation]);

  usePrompt({
    when: dirty && !mutation.isPending,
    message: 'You have unsaved settings changes. Leave this page?',
  });

  useBeforeUnload(
    useCallback(
      (event) => {
        if (!dirty || mutation.isPending) return;
        event.preventDefault();
        event.returnValue = '';
      },
      [dirty, mutation.isPending],
    ),
  );

  return {
    settingsQuery,
    current,
    errors,
    dirty,
    saving: mutation.isPending,
    saveError: mutation.error,
    setCurrent,
    clearErrors,
    discard,
    save,
  };
}