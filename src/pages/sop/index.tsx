import { useEffect, useMemo, useState } from 'react';
import { Button, LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import {
  usePageHeader,
  type HeaderSearchFilterOption,
} from '../../components/page-header-context';
import type { SopDocument } from '../../data/schemas/sop-document-schema';
import { filterSopDocuments, sopService } from '../../features/sop/sop-service';
import { SopList } from './components/sop-list';

export function SopDirectoryPage() {
  const [documents, setDocuments] = useState<SopDocument[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage(null);
      try {
        const [loadedDocs, loadedCategories] = await Promise.all([
          sopService.listGeneralRules(),
          sopService.listGeneralCategories(),
        ]);
        if (!active) return;
        setDocuments(loadedDocs);
        setCategories(loadedCategories);
      } catch {
        if (!active) return;
        setErrorMessage(
          'Daftar dokumen Aturan Umum tidak dapat dimuat saat ini. Silakan muat ulang halaman.',
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  const categoryFilterOptions = useMemo<HeaderSearchFilterOption[]>(() => {
    if (categories.length === 0) return [];
    const counts = new Map<string, number>();
    for (const doc of documents) {
      counts.set(doc.category, (counts.get(doc.category) ?? 0) + 1);
    }

    return [
      { value: '', label: 'Semua kategori', count: documents.length },
      ...categories.map((category) => ({
        value: category,
        label: category,
        count: counts.get(category) ?? 0,
      })),
    ];
  }, [categories, documents]);

  const headerConfig = useMemo(
    () => ({
      title: 'Aturan Umum',
      actions: (
        <LinkButton to="/dokumen/hrga" variant="primary" size="sm">
          Buat Dokumen
        </LinkButton>
      ),
      search:
        !loading && !errorMessage && documents.length > 0
          ? {
              value: query,
              onChange: setQuery,
              placeholder: 'Cari judul, ringkasan, atau ketentuan...',
              ariaLabel: 'Cari aturan umum',
              openAriaLabel: 'Cari aturan umum',
              filterValue: selectedCategory,
              onFilterChange: setSelectedCategory,
              filterLabel: 'Kategori Aturan Umum',
              filterOptions:
                categoryFilterOptions.length > 0 ? categoryFilterOptions : undefined,
            }
          : undefined,
    }),
    [loading, errorMessage, documents.length, query, selectedCategory, categoryFilterOptions],
  );

  usePageHeader(headerConfig);

  const filteredDocuments = useMemo(
    () =>
      filterSopDocuments(documents, {
        query,
        category: selectedCategory,
        scope: 'general',
      }),
    [documents, query, selectedCategory],
  );

  function resetFilters() {
    setQuery('');
    setSelectedCategory('');
  }

  return (
    <PageContainer>
      {loading ? (
        <LoadingState label="Memuat daftar Aturan Umum..." rows={4} />
      ) : errorMessage ? (
        <ErrorState
          title="Gagal memuat Aturan Umum"
          description={errorMessage}
          action={
            <Button variant="primary" onClick={() => window.location.reload()}>
              Muat Ulang
            </Button>
          }
        />
      ) : documents.length === 0 ? (
        <EmptyState
          title="Belum ada dokumen Aturan Umum"
          description="Dokumen ketentuan umum perusahaan akan tampil di sini setelah ditambahkan."
        />
      ) : filteredDocuments.length === 0 ? (
        <EmptyState
          title="Dokumen tidak ditemukan"
          description="Tidak ada dokumen aturan umum yang sesuai dengan kata kunci atau kategori yang dipilih."
          action={
            <Button variant="secondary" onClick={resetFilters}>
              Tampilkan Semua Aturan Umum
            </Button>
          }
        />
      ) : (
        <SopList documents={filteredDocuments} basePath="/aturan-umum" />
      )}
    </PageContainer>
  );
}
