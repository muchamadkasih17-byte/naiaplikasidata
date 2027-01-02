import React, { useMemo, useState } from 'react';

const CUSTOM_OPTION_VALUE = '__NAI_CUSTOM_OPTION__';

interface OptionPickerFieldProps {
  id: string;
  value: string;
  options: readonly string[];
  onChange: (nextValue: string, el?: HTMLInputElement | HTMLSelectElement) => void;
  placeholder?: string;
  customPlaceholder?: string;
  emptyOptionLabel?: string;
  disabled?: boolean;
  className: string;
  title?: string;
  allowCustom?: boolean;
}

/**
 * Pengganti <input list="..."> / <datalist> agar daftar pilihan di HP
 * tidak pernah muncul menempel di atas keyboard virtual.
 */
export const OptionPickerField: React.FC<OptionPickerFieldProps> = ({
  id,
  value,
  options,
  onChange,
  placeholder,
  customPlaceholder,
  emptyOptionLabel = '-- Pilih --',
  disabled = false,
  className,
  title,
  allowCustom = true,
}) => {
  const [isCustomMode, setIsCustomMode] = useState(false);

  const normalizedOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of options) {
      const item = String(raw || '').trim();
      if (!item) continue;
      const key = item.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(item);
    }
    return list;
  }, [options]);

  const trimmedValue = String(value || '').trim();
  const matchedOption = normalizedOptions.find(
    (opt) => opt.toLowerCase() === trimmedValue.toLowerCase()
  );

  // Jika nilai tersimpan tidak ada di daftar, tetap tampilkan sebagai opsi agar data tidak hilang.
  const selectOptions = useMemo(() => {
    if (trimmedValue && !matchedOption) {
      return [trimmedValue, ...normalizedOptions];
    }
    return normalizedOptions;
  }, [normalizedOptions, trimmedValue, matchedOption]);

  const effectiveSelectValue = trimmedValue ? matchedOption || trimmedValue : '';

  if (isCustomMode && allowCustom && !disabled) {
    return (
      <div className="space-y-1.5">
        <input
          id={id}
          type="text"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value, e.target)}
          placeholder={customPlaceholder || placeholder || 'Ketik pilihan...'}
          title={title}
          className={className}
        />
        <button
          type="button"
          onClick={() => setIsCustomMode(false)}
          className="text-xs font-semibold text-[#5E217A] hover:underline"
        >
          Pilih dari daftar
        </button>
      </div>
    );
  }

  return (
    <select
      id={id}
      disabled={disabled}
      value={effectiveSelectValue}
      title={title}
      onChange={(e) => {
        const picked = e.target.value;
        if (picked === CUSTOM_OPTION_VALUE) {
          setIsCustomMode(true);
          return;
        }
        onChange(picked, e.target);
      }}
      className={className}
    >
      <option value="">{placeholder || emptyOptionLabel}</option>
      {selectOptions.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
      {allowCustom && !disabled && (
        <option value={CUSTOM_OPTION_VALUE}>Lainnya (ketik sendiri)...</option>
      )}
    </select>
  );
};
