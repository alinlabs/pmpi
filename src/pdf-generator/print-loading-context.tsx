import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { BrandLoader } from '../components/brand-loader';

interface PrintLoadingEntry {
  id: string;
  label: string;
  sublabel?: string;
}

interface PrintLoadingContextValue {
  entries: PrintLoadingEntry[];
  upsertEntry: (entry: PrintLoadingEntry) => void;
  removeEntry: (id: string) => void;
}

const PrintLoadingContext = createContext<PrintLoadingContextValue | null>(null);

export function PrintLoadingProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<PrintLoadingEntry[]>([]);

  const upsertEntry = useCallback((entry: PrintLoadingEntry) => {
    setEntries((prev) => {
      const idx = prev.findIndex((item) => item.id === entry.id);
      if (idx === -1) return [...prev, entry];
      const existing = prev[idx];
      if (
        existing.label === entry.label &&
        existing.sublabel === entry.sublabel
      ) {
        return prev;
      }
      const next = [...prev];
      next[idx] = entry;
      return next;
    });
  }, []);

  const removeEntry = useCallback((id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const value = useMemo<PrintLoadingContextValue>(
    () => ({ entries, upsertEntry, removeEntry }),
    [entries, upsertEntry, removeEntry],
  );

  return (
    <PrintLoadingContext.Provider value={value}>
      {children}
    </PrintLoadingContext.Provider>
  );
}

export function usePrintLoadingOverlay(
  active: boolean,
  label = 'Menyiapkan dokumen cetak...',
  sublabel = 'Mohon tunggu, tata letak cetak A4 sedang disiapkan.',
) {
  const ctx = useContext(PrintLoadingContext);
  const id = useId();
  const upsertEntry = ctx?.upsertEntry;
  const removeEntry = ctx?.removeEntry;

  useEffect(() => {
    if (!upsertEntry || !removeEntry) return;
    if (active) {
      upsertEntry({ id, label, sublabel });
    } else {
      removeEntry(id);
    }
    return () => {
      removeEntry(id);
    };
  }, [active, id, label, sublabel, upsertEntry, removeEntry]);
}

export function useIsPrintLoadingActive(): boolean {
  const ctx = useContext(PrintLoadingContext);
  return Boolean(ctx && ctx.entries.length > 0);
}

export function PrintLoadingOverlay() {
  const ctx = useContext(PrintLoadingContext);
  const activeEntry =
    ctx && ctx.entries.length > 0
      ? ctx.entries[ctx.entries.length - 1]
      : null;

  if (!activeEntry) {
    return null;
  }

  return (
    <div
      data-testid="print-loading-overlay"
      className="screen-only fixed inset-0 z-50 flex items-center justify-center bg-page/90 p-4"
    >
      <BrandLoader
        variant="document"
        label={activeEntry.label}
        testId="print-loading-brand"
      />
    </div>
  );
}
