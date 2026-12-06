import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Info, Search } from 'lucide-react';
import { formatCurrency } from '../../data/books';
import type { CurrencyCode } from '../../types/bookstore';

interface CurrencyOptionMeta {
  code: CurrencyCode;
  flag: string;
  countryLabel: string;
  currencyName: string;
  symbol: string;
}

const CURRENCY_CATALOG: Record<CurrencyCode, CurrencyOptionMeta> = {
  KES: {
    code: 'KES',
    flag: '🇰🇪',
    countryLabel: 'Kenya',
    currencyName: 'Kenyan Shilling',
    symbol: 'KES',
  },
  USD: {
    code: 'USD',
    flag: '🇺🇸',
    countryLabel: 'United States',
    currencyName: 'US Dollar',
    symbol: '$',
  },
  GBP: {
    code: 'GBP',
    flag: '🇬🇧',
    countryLabel: 'United Kingdom',
    currencyName: 'British Pound',
    symbol: '£',
  },
  EUR: {
    code: 'EUR',
    flag: '🇪🇺',
    countryLabel: 'Europe',
    currencyName: 'Euro',
    symbol: '€',
  },
};

export interface CurrencySelectorProps {
  selectedCurrency: CurrencyCode;
  merchantCurrencies: CurrencyCode[];
  detectedCountryName: string;
  fallbackNotice: string | null;
  lockedQuoteAmount: number | null;
  lockedQuoteCurrency: CurrencyCode | null;
  previewAmounts: Partial<Record<CurrencyCode, number>>;
  disabled?: boolean;
  onSelectCurrency: (currency: CurrencyCode) => void;
}

export function CurrencySelector({
  selectedCurrency,
  merchantCurrencies,
  detectedCountryName,
  fallbackNotice,
  lockedQuoteAmount,
  lockedQuoteCurrency,
  previewAmounts,
  disabled = false,
  onSelectCurrency,
}: CurrencySelectorProps) {
  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const labelId = useId();
  const listboxId = useId();

  const availableOptions = useMemo(
    () =>
      merchantCurrencies
        .map((code) => CURRENCY_CATALOG[code])
        .filter((item): item is CurrencyOptionMeta => Boolean(item)),
    [merchantCurrencies]
  );

  const filteredOptions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return availableOptions;
    return availableOptions.filter(
      (opt) =>
        opt.countryLabel.toLowerCase().includes(q) ||
        opt.code.toLowerCase().includes(q) ||
        opt.currencyName.toLowerCase().includes(q) ||
        opt.symbol.toLowerCase().includes(q)
    );
  }, [availableOptions, searchTerm]);

  const activeMeta = CURRENCY_CATALOG[selectedCurrency] || CURRENCY_CATALOG.USD;

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  useEffect(() => {
    if (open) {
      const idx = filteredOptions.findIndex((o) => o.code === selectedCurrency);
      setHighlightedIndex(idx >= 0 ? idx : 0);
      window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    } else {
      setSearchTerm('');
    }
  }, [open, selectedCurrency]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (highlightedIndex >= filteredOptions.length) {
      setHighlightedIndex(Math.max(0, filteredOptions.length - 1));
    }
  }, [filteredOptions.length, highlightedIndex]);

  const getOptionPreviewAmount = (code: CurrencyCode): number | null => {
    if (lockedQuoteCurrency === code && lockedQuoteAmount !== null) {
      return lockedQuoteAmount;
    }
    const val = previewAmounts[code];
    return typeof val === 'number' && Number.isFinite(val) ? val : null;
  };

  const commitSelection = (code: CurrencyCode) => {
    setOpen(false);
    triggerRef.current?.focus();
    if (code !== selectedCurrency) {
      onSelectCurrency(code);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length
      );
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = filteredOptions[highlightedIndex];
      if (chosen) {
        commitSelection(chosen.code);
      }
    }
  };

  const activePreview = getOptionPreviewAmount(selectedCurrency);

  return (
    <div ref={containerRef} className="space-y-2" onKeyDown={handleKeyDown}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label id={labelId} className="text-xs font-semibold text-[#1D1D1F]">
          Payment currency
        </label>
        <span className="inline-flex items-center gap-1.5 text-xs text-[#6E6E73]">
          <Globe className="w-3.5 h-3.5 text-[#1873CC] shrink-0" aria-hidden="true" />
          <span>Location: {detectedCountryName}</span>
        </span>
      </div>

      <div className="relative">
        <button
          ref={triggerRef}
          type="button"
          role="combobox"
          aria-labelledby={labelId}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={listboxId}
          disabled={disabled}
          onClick={() => !disabled && setOpen((prev) => !prev)}
          className="w-full min-h-[48px] px-4 py-2.5 bg-white border border-[#D2D2D7] hover:border-[#86868B] rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E90FF]"
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="text-lg leading-none shrink-0" aria-hidden="true">
              {activeMeta.flag}
            </span>
            <span className="min-w-0 truncate text-sm font-medium text-[#1D1D1F]">
              {activeMeta.countryLabel} — <span className="font-semibold">{activeMeta.code}</span>
              <span className="text-[#6E6E73] font-normal"> ({activeMeta.symbol})</span>
            </span>
          </span>

          <span className="flex items-center gap-2.5 shrink-0">
            {activePreview !== null && (
              <span className="text-sm font-semibold text-[#1D1D1F] tabular-nums">
                {formatCurrency(activePreview, selectedCurrency)}
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 text-[#6E6E73] transition-transform duration-150 ${
                open ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </span>
        </button>

        {open && (
          <div className="absolute z-30 left-0 right-0 mt-2 bg-white border border-black/12 rounded-xl shadow-[0_18px_40px_-12px_rgba(15,23,42,0.16)] overflow-hidden">
            <div className="p-2.5 border-b border-black/[0.06] bg-[#F5F5F7]">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[#6E6E73] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  placeholder="Search country or currency..."
                  aria-label="Search enabled currencies"
                  aria-controls={listboxId}
                  aria-activedescendant={
                    filteredOptions[highlightedIndex]
                      ? `${listboxId}-opt-${filteredOptions[highlightedIndex].code}`
                      : undefined
                  }
                  className="w-full pl-9 pr-3 py-2 bg-white border border-[#D2D2D7] rounded-lg text-sm text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:border-[#1E90FF]"
                />
              </div>
            </div>

            <ul
              id={listboxId}
              role="listbox"
              aria-labelledby={labelId}
              className="max-h-64 overflow-y-auto divide-y divide-black/[0.04] py-1"
            >
              {filteredOptions.length === 0 ? (
                <li className="px-4 py-3 text-xs text-[#6E6E73]">
                  No enabled currencies match "{searchTerm}".
                </li>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.code === selectedCurrency;
                  const isHighlighted = idx === highlightedIndex;
                  const previewVal = getOptionPreviewAmount(opt.code);

                  return (
                    <li
                      key={opt.code}
                      id={`${listboxId}-opt-${opt.code}`}
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => commitSelection(opt.code)}
                      className={`px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#EBF5FF] text-[#1D1D1F]'
                          : isHighlighted
                            ? 'bg-[#F5F5F7] text-[#1D1D1F]'
                            : 'bg-white text-[#1D1D1F]'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="text-lg leading-none shrink-0" aria-hidden="true">
                          {opt.flag}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-[#1D1D1F] truncate">
                            {opt.countryLabel} — {opt.code}
                          </span>
                          <span className="block text-xs text-[#6E6E73]">
                            {opt.currencyName} ({opt.symbol})
                          </span>
                        </span>
                      </span>

                      <span className="flex items-center gap-2.5 shrink-0">
                        {previewVal !== null && (
                          <span className="text-xs font-semibold text-[#515154] tabular-nums">
                            {lockedQuoteCurrency === opt.code ? '' : 'Est. '}
                            {formatCurrency(previewVal, opt.code)}
                          </span>
                        )}
                        {isSelected && (
                          <Check className="w-4 h-4 text-[#1E90FF] shrink-0" strokeWidth={2.25} />
                        )}
                      </span>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>

      {fallbackNotice && (
        <p
          role="status"
          className="flex items-start gap-2 px-3.5 py-2.5 bg-[#EBF5FF] border border-[#1E90FF]/25 rounded-xl text-xs font-medium text-[#1873CC]"
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{fallbackNotice}</span>
        </p>
      )}
    </div>
  );
}
