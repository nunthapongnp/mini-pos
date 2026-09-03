import { useState, useRef, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface Option {
  value: string;
  label: string;
}

interface PosSelectProps {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  icon?: React.ReactNode;
}

export default function PosSelect({ options, value, onChange, placeholder, className, icon }: PosSelectProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selected = options.find(o => o.value === value);

  return (
    <div ref={ref} className={`relative w-full ${className ?? ''}`}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`pos-input flex w-full items-center justify-between px-3 text-left ${icon ? 'pl-10' : ''}`}
      >
        <span className={`truncate ${selected ? 'text-[var(--pos-text)]' : 'text-[var(--pos-muted)]'}`}>
          {selected?.label ?? placeholder ?? t('common.select')}
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-[var(--pos-muted)] transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-[10px] border border-[rgba(229,232,222,0.9)] bg-[var(--pos-panel)] shadow-[0_12px_36px_rgba(18,43,36,0.14)]">
          <div className="max-h-[280px] overflow-y-auto p-1">
            {options.map(opt => (
              <button
                key={opt.value}
                type="button"
                onClick={() => { onChange(opt.value); setOpen(false); }}
                className={`w-full rounded-md px-3 py-2 text-left text-sm font-semibold transition-colors duration-100 ${
                  value === opt.value
                    ? 'bg-[var(--pos-teal)] text-white'
                    : 'text-[var(--pos-text)] hover:bg-[var(--pos-teal-soft)] hover:text-[var(--pos-teal-dark)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
