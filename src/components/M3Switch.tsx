import { Check } from 'lucide-react';

interface M3SwitchProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}

export function M3Switch({
  id,
  checked,
  onChange,
  label,
  description,
}: M3SwitchProps) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 min-h-[48px]">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer select-none">
        <span className="block text-sm font-medium text-[var(--m3-on-surface)]">
          {label}
        </span>
        {description && (
          <span className="block text-xs text-[var(--m3-on-surface-variant)] mt-0.5">
            {description}
          </span>
        )}
      </label>

      <button
        id={id}
        type="button"
        role="switch"
        data-circle="true"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`m3-focus relative inline-flex h-8 w-[52px] shrink-0 items-center rounded-full border-2 transition-colors cursor-pointer ${
          checked
            ? 'bg-[var(--m3-primary)] border-[var(--m3-primary)]'
            : 'bg-[var(--m3-surface-highest)] border-[var(--m3-outline)]'
        }`}
      >
        <span
          className={`pointer-events-none flex items-center justify-center rounded-full transition-transform duration-150 ${
            checked
              ? 'h-6 w-6 translate-x-[22px] bg-[var(--m3-on-primary)] text-[var(--m3-primary)]'
              : 'h-4 w-4 translate-x-[5px] bg-[var(--m3-outline)] text-transparent'
          }`}
        >
          {checked && <Check size={14} strokeWidth={3} aria-hidden="true" />}
        </span>
      </button>
    </div>
  );
}
