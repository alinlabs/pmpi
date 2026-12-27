import { Delete, Funnel, X } from 'lucide-react';
import { Fragment, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { FloatingPopover } from './floating-popover';
import { OptionCheckCircle } from './option-check-circle';
import type { HeaderSearchConfig, HeaderSearchFilterGroup } from './page-header-context';

export interface HeaderSearchBarProps {
  search: HeaderSearchConfig;
  onClose: () => void;
}

export function HeaderSearchBar({ search, onClose }: HeaderSearchBarProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const filterAnchorRef = useRef<HTMLDivElement | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);

  const hasQuery = search.value.length > 0;

  const filterGroups = useMemo<readonly HeaderSearchFilterGroup[]>(() => {
    if (search.filterGroups && search.filterGroups.length > 0) {
      return search.filterGroups.filter((group) => group.options.length > 0);
    }
    if (search.filterOptions && search.filterOptions.length > 0 && search.onFilterChange) {
      return [
        {
          id: 'default',
          label: search.filterLabel ?? 'Filter Kategori',
          value: search.filterValue ?? '',
          defaultValue: '',
          onChange: search.onFilterChange,
          options: search.filterOptions,
        },
      ];
    }
    return [];
  }, [
    search.filterGroups,
    search.filterOptions,
    search.onFilterChange,
    search.filterLabel,
    search.filterValue,
  ]);

  const hasFilters = filterGroups.length > 0;
  const hasActiveFilter = filterGroups.some(
    (group) => group.value !== (group.defaultValue ?? ''),
  );

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  function handleClearText() {
    search.onChange('');
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }

  function handleCloseSearch() {
    setFilterOpen(false);
    if (search.value.length > 0) {
      search.onChange('');
    }
    for (const group of filterGroups) {
      const defaultVal = group.defaultValue ?? '';
      if (group.value !== defaultVal) {
        group.onChange(defaultVal);
      }
    }
    onClose();
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && !filterOpen) {
      event.preventDefault();
      handleCloseSearch();
    }
  }

  const estimatedPopoverHeight = Math.min(
    360,
    Math.max(
      140,
      filterGroups.reduce((total, group) => total + 36 + group.options.length * 36, 16),
    ),
  );

  return (
    <div
      data-testid="header-search-bar"
      className="w-full flex items-center gap-1.5 sm:gap-2 min-w-0"
    >
      <button
        type="button"
        data-testid="header-search-close"
        onClick={handleCloseSearch}
        aria-label="Tutup pencarian"
        className="w-9 h-9 -ml-1.5 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 shrink-0 cursor-pointer"
      >
        <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
      </button>

      <label htmlFor={inputId} className="sr-only">
        {search.ariaLabel ?? 'Cari pada halaman ini'}
      </label>

      <input
        ref={inputRef}
        id={inputId}
        data-testid="header-search-input"
        type="search"
        enterKeyHint="search"
        value={search.value}
        onChange={(event) => search.onChange(event.target.value)}
        onKeyDown={handleInputKeyDown}
        placeholder={search.placeholder ?? 'Cari...'}
        className="flex-1 min-w-0 h-10 px-1 text-sm sm:text-[0.9375rem] text-ink placeholder:text-ink-muted bg-transparent border-0 rounded-none shadow-none ring-0 focus:ring-0 outline-none focus:outline-none focus-visible:!outline-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
      />

      {hasQuery ? (
        <button
          type="button"
          data-testid="header-search-clear"
          onClick={handleClearText}
          aria-label="Hapus teks pencarian"
          className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 shrink-0 cursor-pointer"
        >
          <Delete className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
        </button>
      ) : null}

      {hasFilters ? (
        <div ref={filterAnchorRef} className="relative shrink-0">
          <button
            type="button"
            data-testid="header-search-filter"
            aria-label={search.filterLabel ?? 'Filter pencarian'}
            aria-haspopup="menu"
            aria-expanded={filterOpen}
            onClick={() => setFilterOpen((prev) => !prev)}
            className={`relative w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors duration-150 cursor-pointer ${
              hasActiveFilter || filterOpen
                ? 'bg-brand-soft text-brand'
                : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
            }`}
          >
            <Funnel className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
            {hasActiveFilter ? (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-brand"
              />
            ) : null}
          </button>

          <FloatingPopover
            open={filterOpen}
            anchorRef={filterAnchorRef}
            onClose={() => setFilterOpen(false)}
            minWidth={232}
            maxWidth={296}
            estimatedHeight={estimatedPopoverHeight}
            className="p-1.5"
          >
            <div
              role="menu"
              aria-label={search.filterLabel ?? 'Filter pencarian'}
              className="max-h-[min(360px,62dvh)] overflow-y-auto"
            >
              {filterGroups.map((group, groupIndex) => (
                <Fragment key={group.id}>
                  {groupIndex > 0 ? (
                    <div className="my-1.5 border-t border-border-base" role="separator" />
                  ) : null}
                  <div>
                    <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      {group.label}
                    </p>
                    <div className="space-y-0.5">
                      {group.options.map((option) => {
                        const isSelected = option.value === group.value;
                        return (
                          <button
                            key={`${group.id}-${option.value || '__all__'}`}
                            type="button"
                            role="menuitemradio"
                            aria-checked={isSelected}
                            onClick={() => {
                              group.onChange(option.value);
                              setFilterOpen(false);
                              requestAnimationFrame(() => {
                                inputRef.current?.focus();
                              });
                            }}
                            className={`w-full px-2.5 py-2 rounded-lg text-sm text-left flex items-center justify-between gap-2 transition-colors duration-100 cursor-pointer ${
                              isSelected
                                ? 'bg-brand-soft text-brand font-medium'
                                : 'text-ink hover:bg-surface-subtle'
                            }`}
                          >
                            <span className="truncate">{option.label}</span>
                            <span className="inline-flex items-center gap-2 shrink-0">
                              {typeof option.count === 'number' ? (
                                <span
                                  className={`text-xs tabular-nums ${
                                    isSelected ? 'text-brand' : 'text-ink-muted'
                                  }`}
                                >
                                  {option.count}
                                </span>
                              ) : null}
                              <OptionCheckCircle selected={isSelected} size="sm" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Fragment>
              ))}
            </div>
          </FloatingPopover>
        </div>
      ) : null}
    </div>
  );
}
