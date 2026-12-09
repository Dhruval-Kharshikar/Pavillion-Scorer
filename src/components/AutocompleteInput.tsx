import { KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';

export interface AutocompleteOption {
  value: string;
  meta?: string;
}

interface AutocompleteInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelectOption?: (option: AutocompleteOption) => void;
  options: AutocompleteOption[];
  placeholder?: string;
  maxLength?: number;
  autoFocus?: boolean;
  inputClassName?: string;
  ariaLabel?: string;
  openOnFocus?: boolean;
  placement?: 'down' | 'up';
}

export function AutocompleteInput({
  value,
  onChange,
  onSelectOption,
  options,
  placeholder,
  maxLength,
  autoFocus = false,
  inputClassName = '',
  ariaLabel,
  openOnFocus = false,
  placement = 'down',
}: AutocompleteInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const sortedOptions = useMemo(
    () =>
      [...options].sort((a, b) =>
        a.value.localeCompare(b.value, undefined, { sensitivity: 'base' })
      ),
    [options]
  );

  const filteredOptions = useMemo(() => {
    const query = value.trim().toLowerCase();
    if (!query) {
      return openOnFocus ? sortedOptions : [];
    }

    const matches = sortedOptions.filter((opt) =>
      opt.value.toLowerCase().includes(query)
    );

    if (
      matches.length === 1 &&
      matches[0].value.trim().toLowerCase() === query
    ) {
      return [];
    }
    return matches;
  }, [value, sortedOptions, openOnFocus]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  const showMenu = isOpen && filteredOptions.length > 0;

  const selectOption = (opt: AutocompleteOption) => {
    onChange(opt.value);
    onSelectOption?.(opt);
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!showMenu) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev < filteredOptions.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev > 0 ? prev - 1 : filteredOptions.length - 1
      );
    } else if (e.key === 'Enter' && highlightedIndex >= 0) {
      e.preventDefault();
      const chosen = filteredOptions[highlightedIndex];
      if (chosen) {
        selectOption(chosen);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setHighlightedIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <input
        type="text"
        maxLength={maxLength}
        autoFocus={autoFocus}
        value={value}
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={showMenu}
        autoComplete="off"
        onFocus={() => {
          setIsOpen(true);
          setHighlightedIndex(-1);
        }}
        onBlur={() => {
          setIsOpen(false);
          setHighlightedIndex(-1);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
          setHighlightedIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={inputClassName}
      />

      {showMenu && (
        <div
          role="listbox"
          className={`absolute left-0 right-0 z-40 max-h-48 overflow-y-auto bg-white dark:bg-[#0B152C] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1 ${
            placement === 'up' ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {filteredOptions.map((opt, idx) => {
            const isHighlighted = idx === highlightedIndex;
            return (
              <button
                key={`${opt.value}_${idx}`}
                type="button"
                role="option"
                aria-selected={isHighlighted}
                onMouseDown={(e) => {
                  e.preventDefault();
                }}
                onClick={() => selectOption(opt)}
                onMouseEnter={() => setHighlightedIndex(idx)}
                className={`w-full px-3.5 py-2 text-left text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors ${
                  isHighlighted
                    ? 'bg-blue-50 text-[#0A1D3D] dark:bg-blue-900/50 dark:text-white'
                    : 'text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="font-medium truncate">{opt.value}</span>
                {opt.meta && (
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                    {opt.meta}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
