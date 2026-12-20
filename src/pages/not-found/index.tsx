import { useMemo } from 'react';
import { LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';

export function NotFoundPage() {
  const headerConfig = useMemo(
    () => ({
      title: 'Halaman tidak ditemukan',
      backTo: '/',
      backLabel: 'Kembali ke Beranda',
    }),
    [],
  );

  usePageHeader(headerConfig);

  return (
    <PageContainer>
      <EmptyState
        title="Tautan tidak dikenali"
        description="Periksa kembali alamat halaman atau kembali ke beranda HR PMPI untuk memilih menu yang tersedia."
        action={
          <LinkButton to="/" variant="primary">
            Kembali ke Beranda
          </LinkButton>
        }
      />
    </PageContainer>
  );
}
