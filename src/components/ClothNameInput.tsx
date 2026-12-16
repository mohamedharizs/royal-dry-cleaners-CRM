import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { CLOTH_PRESETS } from '../constants';

interface ClothNameInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  inputRef?: (el: HTMLInputElement | null) => void;
  onEnterKey?: (isEmpty: boolean) => void;
}

export const ClothNameInput: React.FC<ClothNameInputProps> = ({
  value,
  onChange,
  placeholder = 'Select or type cloth...',
  inputRef,
  onEnterKey,
}) => {
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const filtered = CLOTH_PRESETS.filter((preset) =>
    preset.toLowerCase().includes(value.trim().toLowerCase())
  );

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (preset: string, moveNext = false) => {
    onChange(preset);
    setOpen(false);
    if (moveNext) {
      setTimeout(() => onEnterKey?.(false), 0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      setHighlightIndex(0);
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (value.trim() === '') {
        setOpen(false);
        onEnterKey?.(true);
        return;
      }
      if (open && filtered.length > 0) {
        handleSelect(filtered[highlightIndex] ?? filtered[0], true);
        return;
      }
      setOpen(false);
      onEnterKey?.(false);
      return;
    }

    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((prev) =>
        filtered.length > 0 ? (prev + 1) % filtered.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value.toUpperCase());
            setOpen(true);
            setHighlightIndex(0);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Cloth Name"
          className="pos-input h-10 w-full rounded-lg border border-slate-300 bg-white pl-3 pr-12 text-xs font-semibold uppercase text-slate-900 placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB]"
        />
        {value && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              onChange('');
              setOpen(true);
            }}
            className="absolute right-7 text-slate-400 hover:text-slate-700"
            aria-label="Clear cloth name"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen((o) => !o)}
          className="absolute right-2 text-slate-400 hover:text-slate-700"
          aria-label="Toggle cloth presets"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {open && filtered.length > 0 && (
        <ul className="absolute z-40 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-white/10 dark:bg-[#17181C]">
          {filtered.map((preset, idx) => (
            <li key={preset}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(preset, true);
                }}
                className={`w-full px-3 py-2 text-left text-xs font-semibold tracking-wide transition-colors ${
                  idx === highlightIndex
                    ? 'bg-[#16A34A] text-white'
                    : 'text-slate-800 hover:bg-emerald-50 dark:text-[#F9FAFB] dark:hover:bg-white/10'
                }`}
              >
                {preset}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
