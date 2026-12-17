// Developed by Builtify.

import type { Ref } from 'react';
import { useMemo, useState } from 'react';

import { AdminIcon } from './AdminIcon';

export interface SearchableLocationOption {
  id: string;
  name: string;
  code?: string | null;
  postalCode?: string | null;
}

export function SearchableLocationField({
  value,
  onValueChange,
  options,
  onSelect,
  placeholder,
  emptyMessage,
  disabled,
  getOptionLabel = (option) => option.name,
  inputRef,
  inputName,
  invalid,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: SearchableLocationOption[];
  onSelect: (option: SearchableLocationOption) => void;
  placeholder: string;
  emptyMessage: string;
  disabled?: boolean;
  getOptionLabel?: (option: SearchableLocationOption) => string;
  inputRef?: Ref<HTMLInputElement>;
  inputName?: string;
  invalid?: boolean;
}): JSX.Element {
  const [isOpen, setIsOpen] = useState(false);

  const filteredOptions = useMemo(() => {
    const query = value.trim().toLowerCase();
    if (!query) return options;

    return options.filter((option) =>
      [option.name, option.code, option.postalCode]
        .filter(Boolean)
        .some((part) => part?.toLowerCase().includes(query)),
    );
  }, [options, value]);

  return (
    <div className="relative">
      <div className="relative">
        <AdminIcon
          name="search"
          className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        />
        <input
          ref={inputRef}
          name={inputName}
          value={value}
          onChange={(event) => {
            onValueChange(event.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setIsOpen(false), 120);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            const firstOption = filteredOptions[0];
            if (!firstOption) return;
            event.preventDefault();
            onSelect(firstOption);
            setIsOpen(false);
          }}
          disabled={disabled}
          placeholder={placeholder}
          aria-invalid={invalid ? 'true' : 'false'}
          className="admin-input pl-11"
        />
      </div>

      {isOpen && !disabled ? (
        <div className="absolute z-20 mt-2 max-h-64 w-full overflow-auto rounded-[10px] border border-slate-200 bg-white p-2 shadow-[var(--shadow-xs)]">
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  onSelect(option);
                  setIsOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-[14px] px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-100"
              >
                <span className="font-medium text-slate-900">{getOptionLabel(option)}</span>
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-sm text-slate-500">{emptyMessage}</div>
          )}
        </div>
      ) : null}
    </div>
  );
}
