import { History } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/button';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import { filterDocumentCategoriesByGroup } from '../../features/documents/document-group-routing';
import { documentService } from '../../features/documents/document-service';
import { buildHrgaCatalogSections } from '../../features/documents/hrga-catalog';
import { DocumentCatalogRow } from './document-catalog-row';

export function DokumenHrgaPage() {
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
        setCategories(filterDocumentCategoriesByGroup(config.categories, 'hrga'));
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
      title: 'Dokumen HRGA',
      actions: (
        <Link
          to="/dokumen/hrga/riwayat"
          data-testid="dokumen-hrga-riwayat-nav"
          aria-label="Riwayat Dokumen HRGA"
          title="Riwayat Dokumen HRGA"
          className="w-9 h-9 inline-flex items-center justify-center rounded-lg border bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 shrink-0"
        >
          <History className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ),
      search: {
        value: query,
        onChange: setQuery,
        placeholder: 'Cari jenis dokumen HRGA atau keterangan...',
        ariaLabel: 'Cari dokumen HRGA',
        openAriaLabel: 'Cari dokumen HRGA',
      },
    }),
    [query],
  );

  usePageHeader(headerConfig);

  const sections = useMemo(
    () => buildHrgaCatalogSections(categories, query),
    [categories, query],
  );

  const hasActiveQuery = query.trim().length > 0;

  return (
    <PageContainer className="pb-24 lg:pb-28">
      <section aria-label="Daftar jenis dokumen HRGA tersedia" className="space-y-4">
        {loading ? (
          <LoadingState label="Memuat daftar dokumen HRGA..." rows={5} />
        ) : sections.length === 0 ? (
          <div className="bg-surface border border-border-base rounded-lg px-6 py-10 text-center space-y-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-ink">
                Jenis dokumen HRGA tidak ditemukan
              </p>
              <p className="text-xs text-ink-secondary">
                Ubah kata kunci pencarian untuk melihat jenis dokumen HRGA yang tersedia.
              </p>
            </div>
            {hasActiveQuery ? (
              <Button variant="secondary" size="sm" onClick={() => setQuery('')}>
                Tampilkan Semua Dokumen HRGA
              </Button>
            ) : null}
          </div>
        ) : (
          <div data-testid="dokumen-hrga-list" className="space-y-7">
            {sections.map((section) => (
              <section
                key={section.id}
                aria-labelledby={`hrga-section-${section.id}`}
                data-testid={`dokumen-hrga-section-${section.id}`}
                className="space-y-3"
              >
                <h2
                  id={`hrga-section-${section.id}`}
                  className="text-left text-base font-bold text-ink border-l-[3px] border-brand pl-2.5 leading-snug"
                >
                  {section.title}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {section.entries.map((entry) => (
                    <DocumentCatalogRow key={entry.id} entry={entry} headingTag="h3" />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>
    </PageContainer>
  );
}
