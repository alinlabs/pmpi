import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export interface HeaderSearchFilterOption {
  value: string;
  label: string;
  count?: number;
}

export interface HeaderSearchFilterGroup {
  id: string;
  label: string;
  value: string;
  defaultValue?: string;
  onChange: (value: string) => void;
  options: readonly HeaderSearchFilterOption[];
}

export interface HeaderSearchConfig {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  openAriaLabel?: string;
  filterValue?: string;
  onFilterChange?: (value: string) => void;
  filterLabel?: string;
  filterOptions?: readonly HeaderSearchFilterOption[];
  filterGroups?: readonly HeaderSearchFilterGroup[];
}

export interface PageHeaderConfig {
  title: string;
  description?: string;
  mobileDescription?: string;
  backTo?: string;
  backLabel?: string;
  onBack?: () => void;
  actions?: ReactNode;
  search?: HeaderSearchConfig;
}

const PageHeaderStateContext = createContext<PageHeaderConfig | null>(null);
const PageHeaderSetterContext = createContext<((config: PageHeaderConfig | null) => void) | null>(
  null,
);
const HeaderSearchOpenContext = createContext<boolean>(false);
const HeaderSearchOpenSetterContext = createContext<((open: boolean) => void) | null>(null);

export function PageHeaderProvider({ children }: { children: ReactNode }) {
  const [headerConfig, setHeaderConfig] = useState<PageHeaderConfig | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const setConfig = useCallback((config: PageHeaderConfig | null) => {
    setHeaderConfig(config);
  }, []);

  const setSearchOpen = useCallback((open: boolean) => {
    setIsSearchOpen(open);
  }, []);

  return (
    <PageHeaderSetterContext.Provider value={setConfig}>
      <HeaderSearchOpenSetterContext.Provider value={setSearchOpen}>
        <PageHeaderStateContext.Provider value={headerConfig}>
          <HeaderSearchOpenContext.Provider value={isSearchOpen}>
            {children}
          </HeaderSearchOpenContext.Provider>
        </PageHeaderStateContext.Provider>
      </HeaderSearchOpenSetterContext.Provider>
    </PageHeaderSetterContext.Provider>
  );
}

export function usePageHeaderState(): PageHeaderConfig | null {
  return useContext(PageHeaderStateContext);
}

export function useHeaderSearchOpen(): boolean {
  return useContext(HeaderSearchOpenContext);
}

export function useHeaderSearchControl(): {
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
} {
  const isSearchOpen = useContext(HeaderSearchOpenContext);
  const setSearchOpen = useContext(HeaderSearchOpenSetterContext);

  return useMemo(
    () => ({
      isSearchOpen,
      setIsSearchOpen: setSearchOpen ?? (() => {}),
    }),
    [isSearchOpen, setSearchOpen],
  );
}

export function usePageHeader(config: PageHeaderConfig | null) {
  const setPageHeader = useContext(PageHeaderSetterContext);

  useLayoutEffect(() => {
    if (!setPageHeader) return;
    setPageHeader(config);
  }, [setPageHeader, config]);

  useLayoutEffect(() => {
    if (!setPageHeader) return;
    return () => {
      setPageHeader(null);
    };
  }, [setPageHeader]);
}
