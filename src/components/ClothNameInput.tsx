import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { CLOTH_PRESETS } from '../constants';

interface ClothNameInputProps {
  value: string;
  onChange: (val: string) => void;
  suggestions?: string[];
  placeholder?: string;
  inputRef?: (el: HTMLInputElement | null) => void;
  onEnterKey?: (isEmpty: boolean) => void;
}

const MAX_VISIBLE_OPTIONS = 12;

export const ClothNameInput: React.FC<ClothNameInputProps> = ({
  value,
  onChange,
  suggestions = CLOTH_PRESETS,
  placeholder = 'Select or type garment...',
  inputRef,
  onEnterKey,
}) => {
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const localInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const filtered = useMemo(() => {
    const query = value.trim().toUpperCase();
    if (!query) {
      return suggestions.slice(0, MAX_VISIBLE_OPTIONS);
    }
    const startsWithMatches: string[] = [];
    const containsMatches: string[] = [];
    for (const item of suggestions) {
      if (item.startsWith(query)) {
        startsWithMatches.push(item);
      } else if (item.includes(query)) {
        containsMatches.push(item);
      }
    }
    return [...startsWithMatches, ...containsMatches].slice(0, MAX_VISIBLE_OPTIONS);
  }, [suggestions, value]);

  const updatePosition = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const estimatedHeight = Math.min(264, Math.max(48, filtered.length * 36 + 8));
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    setMenuStyle({
      top: openUpward ? rect.top - 4 : rect.bottom + 4,
      left: rect.left,
      width: Math.max(rect.width, 200),
      openUpward,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleReposition = () => updatePosition();
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open, filtered.length]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!listRef.current || !listRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open || highlightIndex < 0 || !listRef.current) return;
    const activeEl = listRef.current.children[highlightIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, highlightIndex]);

  const handleSelect = (preset: string, moveNext = false) => {
    onChange(preset);
    setOpen(false);
    setHighlightIndex(-1);
    if (moveNext) {
      setTimeout(() => onEnterKey?.(false), 0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex(filtered.length > 0 ? 0 : -1);
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (open && filtered.length > 0 && highlightIndex >= 0 && highlightIndex < filtered.length) {
        handleSelect(filtered[highlightIndex], true);
        return;
      }
      if (value.trim() === '') {
        setOpen(false);
        onEnterKey?.(true);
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
        filtered.length > 0 ? (prev + 1) % filtered.length : -1
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((prev) =>
        filtered.length > 0
          ? prev <= 0
            ? filtered.length - 1
            : prev - 1
          : -1
      );
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <input
          ref={(el) => {
            localInputRef.current = el;
            inputRef?.(el);
          }}
          type="text"
          value={value}
          onChange={(e) => {
            const nextVal = e.target.value.toUpperCase();
            onChange(nextVal);
            setOpen(true);
            setHighlightIndex(nextVal.trim() ? 0 : -1);
          }}
          onFocus={() => {
            setOpen(true);
            setHighlightIndex(value.trim() ? 0 : -1);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Garment / Product"
          aria-expanded={open}
          aria-autocomplete="list"
          className="pos-input h-10 w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] pl-3 pr-12 text-xs font-semibold uppercase text-[var(--text-primary)] placeholder:font-normal placeholder:normal-case placeholder:text-[var(--text-muted)]"
        />
        {value && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              onChange('');
              setOpen(true);
              setHighlightIndex(-1);
              localInputRef.current?.focus();
            }}
            className="absolute right-7 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Clear garment name"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setOpen((o) => !o);
            localInputRef.current?.focus();
          }}
          className="absolute right-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          aria-label="Toggle garment suggestions"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {open &&
        filtered.length > 0 &&
        menuStyle &&
        createPortal(
          <ul
            ref={listRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: menuStyle.top,
              left: menuStyle.left,
              width: menuStyle.width,
              transform: menuStyle.openUpward ? 'translateY(-100%)' : undefined,
            }}
            className="z-50 max-h-64 overflow-y-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-elevated)] py-1 shadow-xl"
          >
            {filtered.map((preset, idx) => (
              <li key={preset} role="option" aria-selected={idx === highlightIndex}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(preset, true);
                  }}
                  onMouseEnter={() => setHighlightIndex(idx)}
                  className={`w-full px-3 py-2 text-left text-xs font-semibold tracking-wide transition-colors ${
                    idx === highlightIndex
                      ? 'bg-[#16A34A] text-white'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-readonly)]'
                  }`}
                >
                  {preset}
                </button>
              </li>
            ))}
          </ul>,
          document.body
        )}
    </div>
  );
};
