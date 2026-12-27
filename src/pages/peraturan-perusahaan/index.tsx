import { useMemo } from 'react';
import { LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';

export function PeraturanPerusahaanPage() {
  const headerConfig = useMemo(
    () => ({
      title: 'Peraturan Perusahaan',
    }),
    [],
  );

  usePageHeader(headerConfig);

  return (
    <PageContainer>
      <EmptyState
        title="Dokumen Peraturan Perusahaan belum tersedia"
        description="Dokumen resmi Peraturan Perusahaan akan ditampilkan di sini setelah ditambahkan. Sementara itu, seluruh SOP alur kerja dan ketentuan umum dapat dibaca pada menu SOP & Umum."
        action={
          <LinkButton to="/aturan-umum" variant="primary">
            Buka SOP &amp; Umum
          </LinkButton>
        }
      />
    </PageContainer>
  );
}
