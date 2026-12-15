import { History } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/button';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import { filterDocumentCategoriesByGroup } from '../../features/documents/document-group-routing';
import {
  documentService,
  filterDocumentCatalog,
} from '../../features/documents/document-service';
import { DocumentCatalogRow } from './document-catalog-row';

export function DokumenUmumPage() {
  const [categories, setCategories] = useState<SubmissionCategoryCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;

    async function loadCatalog() {
      setLoading(true);
      try {
        const config = await documentService.loadConfig();
        if (!active) return;
        setCategories(filterDocumentCategoriesByGroup(config.categories, 'umum'));
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const headerConfig = useMemo(
    () => ({
      title: 'Dokumen Umum',
      actions: (
        <Link
          to="/dokumen/umum/riwayat"
          data-testid="dokumen-umum-riwayat-nav"
          aria-label="Riwayat Dokumen Umum"
          title="Riwayat Dokumen Umum"
          className="w-9 h-9 inline-flex items-center justify-center rounded-lg border bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 shrink-0"
        >
          <History className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ),
      search: {
        value: query,
        onChange: setQuery,
        placeholder: 'Cari jenis dokumen umum, cuti, izin, atau keterangan...',
        ariaLabel: 'Cari dokumen umum',
        openAriaLabel: 'Cari dokumen umum',
      },
    }),
    [query],
  );

  usePageHeader(headerConfig);

  const filteredCategories = useMemo(
    () =>
      filterDocumentCatalog(categories, {
        group: 'umum',
        query,
      }),
    [categories, query],
  );

  const hasActiveQuery = query.trim().length > 0;

  return (
    <PageContainer>
      <section aria-label="Daftar jenis dokumen umum tersedia" className="space-y-4">
        {loading ? (
          <LoadingState label="Memuat daftar dokumen umum..." rows={5} />
        ) : filteredCategories.length === 0 ? (
          <div className="bg-surface border border-border-base rounded-lg px-6 py-10 text-center space-y-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-ink">
                Jenis dokumen umum tidak ditemukan
              </p>
              <p className="text-xs text-ink-secondary">
                Ubah kata kunci pencarian untuk melihat jenis dokumen umum yang tersedia.
              </p>
            </div>
            {hasActiveQuery ? (
              <Button variant="secondary" size="sm" onClick={() => setQuery('')}>
                Tampilkan Semua Dokumen Umum
              </Button>
            ) : null}
          </div>
        ) : (
          <div data-testid="dokumen-group-umum" className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base font-semibold text-ink">Dokumen Umum</h2>
              <span className="text-xs text-ink-muted tabular-nums">
                {filteredCategories.length} jenis dokumen
              </span>
            </div>

            <div
              data-testid="dokumen-umum-list"
              className="bg-surface border border-border-base rounded-lg divide-y divide-border-base"
            >
              {filteredCategories.map((cat) => (
                <DocumentCatalogRow key={cat.category} cat={cat} headingTag="h3" />
              ))}
            </div>
          </div>
        )}
      </section>

      <p className="mt-6 text-xs text-ink-muted max-w-2xl leading-relaxed">
        Catatan: Penyimpanan pada versi ini hanya bersifat lokal di browser pada perangkat yang
        sedang digunakan. Data tidak disinkronkan antarperangkat dan tidak terkirim otomatis ke HRGA.
      </p>
    </PageContainer>
  );
}
